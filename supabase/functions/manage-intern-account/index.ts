import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createClient} from "npm:@supabase/supabase-js@2";

const ALLOWED_ORIGINS=new Set([
 "https://intrack-live.vercel.app",
 "https://intrack-live-git-feature-intrack-v2-platform-danielbytes.vercel.app",
 "http://localhost:3000",
]);
function corsHeaders(request:Request){
 const origin=request.headers.get("Origin")??"";
 const allowed=ALLOWED_ORIGINS.has(origin);
 return {
  ...(allowed?{"Access-Control-Allow-Origin":origin}:{}),
  "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods":"POST, OPTIONS",
  "Vary":"Origin",
 };
}
function json(body:unknown,status=200,headers:Record<string,string>={}){
 return new Response(JSON.stringify(body),{status,headers:{...headers,"Content-Type":"application/json","Cache-Control":"no-store"}});
}
Deno.serve(async(req:Request)=>{
 const headers=corsHeaders(req);
 const origin=req.headers.get("Origin")??"";
 if(origin&&!ALLOWED_ORIGINS.has(origin))return json({error:"Origin not allowed."},403,headers);
 if(req.method==="OPTIONS")return new Response("ok",{headers});
 if(req.method!=="POST")return json({error:"Method not allowed."},405,headers);
 try{
  const authorization=req.headers.get("Authorization")??"";
  const accessToken=authorization.replace(/^Bearer\s+/i,"").trim();
  if(!accessToken)return json({error:"Administrator sign-in required."},401,headers);
  const url=Deno.env.get("SUPABASE_URL");
  const publishableKeys=JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")??"{}");
  const secretKeys=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")??"{}");
  const publishableKey=publishableKeys.default??Deno.env.get("SUPABASE_ANON_KEY");
  const secretKey=secretKeys.default??Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!publishableKey||!secretKey)return json({error:"Intern account management is not configured."},500,headers);
  const userClient=createClient(url,publishableKey,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
  const {data:userData,error:userError}=await userClient.auth.getUser(accessToken);
  if(userError||!userData.user)return json({error:"Your session is invalid. Sign in again."},401,headers);

  const adminClient=createClient(url,secretKey,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
  const {data:actor,error:actorError}=await adminClient.from("admins")
   .select("id,role,active")
   .eq("auth_user_id",userData.user.id)
   .eq("active",true)
   .maybeSingle();
  if(actorError||!actor||!["owner","admin"].includes(actor.role))return json({error:"Only an active administrator can manage intern access."},403,headers);

  const body=await req.json().catch(()=>({}));
  const internId=String(body.internId??"").trim();
  const active=body.active;
  if(!internId||typeof active!=="boolean")return json({error:"A valid intern and target access status are required."},400,headers);

  const {data:intern,error:internError}=await adminClient.from("interns")
   .select("id,full_name,email,auth_user_id,active")
   .eq("id",internId).maybeSingle();
  if(internError||!intern)return json({error:"Intern record not found."},404,headers);
  if(intern.active===active)return json({ok:true,active,alreadySet:true},200,headers);

  const {error:updateError}=await adminClient.from("interns")
   .update({active,updated_at:new Date().toISOString()})
   .eq("id",internId);
  if(updateError){
   if(updateError.code==="P0001"&&/active administrator account/i.test(updateError.message)){
    return json({ok:false,code:"active-role-conflict",error:updateError.message},200,headers);
   }
   return json({error:"Could not update the intern access status."},500,headers);
  }

  // Keep the Google Auth identity. Removing it here can cascade-delete a linked
  // (inactive) administrator record because admins.auth_user_id references auth.users.
  // The inactive intern row itself blocks all INTRACK access; the Auth account
  // does not grant access without an active application role.
  return json({
   ok:true,
   active,
   identityRetained:!active&&!!intern.auth_user_id,
  },200,headers);
 }catch{
  return json({error:"The intern account update could not be processed."},500,headers);
 }
});
