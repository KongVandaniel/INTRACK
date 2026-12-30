import { requireAdmin } from '@/lib/auth';

export default async function SettingsPage(){
  const {admin}=await requireAdmin();
  return (
    <div className="configuration-page configuration-page--settings">
      <header className="configuration-heading">
        <h1 className="page-title">Settings</h1>
        <p className="subtle">Administrator account and system configuration.</p>
      </header>
      <section className="card settings-panel">
        <h2 className="settings-panel-title">Administrator account</h2>
        <div className="settings-account-grid">
          <div className="settings-field">
            <div className="label">Display name</div>
            <div className="settings-field-value">{admin.display_name||'Administrator'}</div>
          </div>
          <div className="settings-field">
            <div className="label">Email address</div>
            <div className="settings-field-value">{admin.email}</div>
          </div>
        </div>
        <div className="notice notice-info" style={{marginTop:18}}>Administrator accounts are provisioned during initial setup. Public registration is disabled.</div>
      </section>
    </div>
  );
}
