import Link from 'next/link';
import {ArrowLeft,ArrowUpRight,CalendarCheck,LockKeyhole,ShieldCheck} from 'lucide-react';
import {GoogleSignInButton} from '@/components/google-sign-in-button';
import {IntrackLogo} from '@/components/intrack-logo';

export default async function AdminLogin({
  searchParams,
}:{
  searchParams:Promise<{error?:string}>;
}) {
  const {error}=await searchParams;

  return (
    <main className="admin-auth-screen">
      <div className="admin-auth-frame">
        <aside className="admin-auth-story" aria-label="About INTRACK">
          <div className="admin-auth-brand-row">
            <IntrackLogo/>
            <span className="admin-auth-version">OPERATIONS / V2</span>
          </div>

          <div className="admin-auth-story-copy">
            <div className="admin-auth-eyebrow"><span/>ATTENDANCE MANAGEMENT</div>
            <h1>Every shift.<br/><em>Accounted for.</em></h1>
            <p>
              A focused workspace for the people responsible for keeping
              attendance accurate, exceptions visible and daily operations moving.
            </p>
          </div>

          <div className="admin-auth-features">
            <div className="admin-auth-feature">
              <span className="admin-auth-feature-icon"><CalendarCheck size={18}/></span>
              <span>
                <strong>One operational view</strong>
                <small>Sessions, check-ins and attendance exceptions in context.</small>
              </span>
            </div>
            <div className="admin-auth-feature">
              <span className="admin-auth-feature-icon"><ShieldCheck size={18}/></span>
              <span>
                <strong>Access by approval</strong>
                <small>Administrator privileges remain under Owner control.</small>
              </span>
            </div>
          </div>

          <div className="admin-auth-story-footer">
            <span>INTRACK / ATTENDANCE OPERATIONS</span>
            <span>BUILT FOR CLARITY</span>
          </div>
        </aside>

        <section className="admin-auth-panel" aria-labelledby="admin-auth-title">
          <div className="admin-auth-panel-header">
            <span>ADMINISTRATOR PORTAL</span>
            <span className="admin-auth-restricted"><LockKeyhole size={12}/> RESTRICTED ACCESS</span>
          </div>

          <div className="admin-auth-panel-body">
            <div className="admin-auth-eyebrow">OWNER-APPROVED ACCOUNT</div>
            <h2 id="admin-auth-title">Sign in to INTRACK</h2>
            <p className="admin-auth-intro">
              Continue with the Google account approved by your INTRACK Owner.
              Public administrator registration is disabled.
            </p>

            {error==='oauth'&&(
              <div className="admin-auth-error" role="alert">
                Google sign-in could not be completed. Please try again.
              </div>
            )}

            <div className="admin-auth-provider">
              <GoogleSignInButton enabled={process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED==='true'}/>
            </div>

            <div className="admin-auth-policy">
              <ShieldCheck size={17}/>
              <span>
                <strong>Your role is verified after sign-in.</strong>
                <small>Only registered, active INTRACK administrator accounts can enter this workspace.</small>
              </span>
            </div>

            <nav className="admin-auth-links" aria-label="Other INTRACK destinations">
              <Link href="/admin/setup" className="admin-auth-owner-link">
                First-time Owner setup <ArrowUpRight size={14}/>
              </Link>
              <div>
                <Link href="/login"><ArrowLeft size={13}/> Staff sign in</Link>
                <Link href="/attendance">Attendance portal</Link>
              </div>
            </nav>
          </div>

          <div className="admin-auth-panel-footer">
            <span>ROLE VALIDATION</span>
            <span>ACTIVE USERS ONLY</span>
          </div>
        </section>
      </div>
    </main>
  );
}
