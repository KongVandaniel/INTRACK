import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createClient} from "npm:@supabase/supabase-js@2";

const APP_URL="https://intrack-live.vercel.app";
const corsHeaders={
 "Access-Control-Allow-Origin":APP_URL,
 "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
 "Access-Control-Allow-Methods":"POST, OPTIONS",
 "Vary":"Origin",
};
function json(body:unknown,status=200){
 return new Response(JSON.stringify(body),{status,headers:{...corsHeaders,"Content-Type":"application/json","Cache-Control":"no-store"}});
}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:corsHeaders});
 if(req.method!=="POST")return json({error:"Method not allowed."},405);
 try{
  const authorization=req.headers.get("Authorization")??"";
  const accessToken=authorization.replace(/^Bearer\s+/i,"").trim();
  if(!accessToken)return json({error:"Administrator sign-in required."},401);
  const url=Deno.env.get("SUPABASE_URL");
  const publishableKeys=JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")??"{}");
  const secretKeys=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")??"{}");
  const publishableKey=publishableKeys.default??Deno.env.get("SUPABASE_ANON_KEY");
  const secretKey=secretKeys.default??Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!publishableKey||!secretKey)return json({error:"Intern account management is not configured."},500);
  const userClient=createClient(url,publishableKey,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
  const {data:userData,error:userError}=await userClient.auth.getUser(accessToken);
  if(userError||!userData.user)return json({error:"Your session is invalid. Sign in again."},401);

  const adminClient=createClient(url,secretKey,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
  const {data:actor,error:actorError}=await adminClient.from("admins")
   .select("id,role,active")
   .eq("auth_user_id",userData.user.id)
   .eq("active",true)
   .maybeSingle();
  if(actorError||!actor||!["owner","admin"].includes(actor.role))return json({error:"Only an active administrator can manage intern access."},403);

  const body=await req.json().catch(()=>({}));
  const internId=String(body.internId??"").trim();
  const active=body.active;
  if(!internId||typeof active!=="boolean")return json({error:"A valid intern and target access status are required."},400);

  const {data:intern,error:internError}=await adminClient.from("interns")
   .select("id,full_name,email,auth_user_id,active")
   .eq("id",internId).maybeSingle();
  if(internError||!intern)return json({error:"Intern record not found."},404);
  if(intern.active===active)return json({ok:true,active,alreadySet:true});

  // Disable the app-level identity first. RLS and server-side role resolution
  // immediately stop granting access before the Auth user is removed.
  const {error:updateError}=await adminClient.from("interns")
   .update({active,updated_at:new Date().toISOString()})
   .eq("id",internId);
  if(updateError)return json({error:"Could not update the intern access status."},500);

  if(!active&&intern.auth_user_id){
   const {error:deleteError}=await adminClient.auth.admin.deleteUser(intern.auth_user_id);
   if(deleteError){
    // The intern remains inactive; retain the database block and report the
    // Auth cleanup issue so an administrator can retry safely.
    return json({error:"The intern is deactivated in INTRACK, but the Microsoft-linked Supabase login could not be removed. Retry account cleanup or contact the Owner."},500);
   }
  }

  return json({ok:true,active,identityRemoved:!active&&!!intern.auth_user_id});
 }catch{
  return json({error:"The intern account update could not be processed."},500);
 }
});
