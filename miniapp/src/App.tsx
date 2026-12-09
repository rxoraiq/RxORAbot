import { useEffect, useState } from 'react';
import {
  Activity, Bell, BookOpen, CalendarClock, ChevronRight, Clock3, FileText,
  Globe2, Languages, LockKeyhole, Pill, ScanLine, ShieldCheck, Sparkles,
  UserRound, Home, CircleHelp
} from 'lucide-react';
import { callEndpoint } from './serverless';

type Lang = 'en' | 'ar';
type Page = 'home' | 'scan' | 'drugs' | 'schedule' | 'profile' | 'admin';
type Profile = {
  telegramId: number;
  firstName: string;
  language: Lang;
  timezone: string;
  policyVersion: string;
  privacyAcknowledged: boolean;
  healthProcessingGranted: boolean;
  isOwner: boolean;
  botUsername: string;
  supportUsername: string;
  supportUrl: string | null;
};
const text = {
  en: {
    welcome: 'Your intelligent prescription companion',
    sub: 'A calmer, clearer way to understand medication information.',
    scan: 'Prescription reader', drugs: 'Drug information',
    schedule: 'Medication reminders', profile: 'Account & privacy',
    home: 'Home', scanTab: 'Scan', drugTab: 'Drugs', scheduleTab: 'Reminders',
    privacy: 'Privacy comes first', privacyText: 'RxORA is being configured. Do not submit real prescriptions until secure upload, processing consent and medical review are enabled.',
    accept: 'I have read the privacy notice',
    continue: 'Continue', notReady: 'Not enabled yet', scanText: 'Secure prescription image upload and OCR will be activated in a later milestone. Do not upload real prescriptions yet.',
    drugText: 'A verified, licensed medication reference source has not been connected yet. RxORA will not show invented drug facts.',
    reminderText: 'The reminder scheduler is a technical preview. Do not rely on it for time-critical or safety-critical medication.',
    firstName: 'Account', timezone: 'Time zone', language: 'Language', sources: 'Sources & verification',
    help: 'Help & safety', support: 'Contact support', owner: 'Owner dashboard', delete: 'Delete my RxORA data', deleteConfirm: 'Delete this Telegram account’s RxORA database records?',
    deleted: 'RxORA application records deleted.', back: 'Back', loading: 'Loading…', error: 'Could not load RxORA data.',
    notice: 'Informational support only — not diagnosis, prescribing or emergency care.', adminTitle: 'Owner dashboard', adminHint: 'Aggregate system counts only. No patient-level prescription content is displayed.'
  },
  ar: {
    welcome: 'رفيقك الذكي لفهم الوصفات والأدوية',
    sub: 'طريقة أوضح وأكثر تنظيماً لفهم المعلومات الدوائية.',
    scan: 'قارئ الوصفات', drugs: 'معلومات الأدوية',
    schedule: 'تذكيرات الأدوية', profile: 'الحساب والخصوصية',
    home: 'الرئيسية', scanTab: 'الوصفات', drugTab: 'الأدوية', scheduleTab: 'التذكيرات',
    privacy: 'الخصوصية أولاً', privacyText: 'يجري إعداد RxORA. لا ترسل وصفات طبية حقيقية قبل تفعيل الرفع الآمن وموافقة معالجة البيانات والمراجعة الطبية.',
    accept: 'قرأت إشعار الخصوصية',
    continue: 'متابعة', notReady: 'غير مفعّل حالياً', scanText: 'سيتم تفعيل رفع صور الوصفات ومعالجتها بطريقة آمنة في مرحلة لاحقة. لا ترفع وصفات حقيقية الآن.',
    drugText: 'لم يتم ربط مصدر دوائي مرخّص وموثوق بعد؛ لذلك لن يعرض RxORA معلومات دوائية مخمّنة.',
    reminderText: 'محرك التذكيرات في مرحلة الإعداد التقني. لا تعتمد عليه للأدوية الحرجة أو التي تتطلب توقيتاً دقيقاً.',
    firstName: 'الحساب', timezone: 'المنطقة الزمنية', language: 'اللغة', sources: 'المصادر والتحقق',
    help: 'المساعدة والسلامة', support: 'التواصل مع الدعم', owner: 'لوحة المالك', delete: 'حذف بيانات RxORA', deleteConfirm: 'هل تريد حذف سجلات حسابك من قاعدة بيانات RxORA؟',
    deleted: 'تم حذف سجلات RxORA الخاصة بحسابك.', back: 'رجوع', loading: 'جارٍ التحميل…', error: 'تعذر تحميل بيانات RxORA.',
    notice: 'معلومات مساعدة فقط؛ لا يقدم تشخيصاً أو وصف علاج أو رعاية طارئة.', adminTitle: 'لوحة المالك', adminHint: 'إحصائيات إجمالية للنظام فقط، دون عرض محتوى وصفات المستخدمين.'
  }
};

export default function App() {
  const [lang, setLang] = useState<Lang>('en');
  const [page, setPage] = useState<Page>('home');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [privacyChecked, setPrivacyChecked] = useState(false);
  const [adminStats, setAdminStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const t = text[lang];
  const rtl = lang === 'ar';

  useEffect(() => {
    window.Telegram?.WebApp?.ready();
    window.Telegram?.WebApp?.expand();
    callEndpoint<Profile>('getProfile')
      .then(p => { setProfile(p); setLang(p.language || 'en'); })
      .catch(e => setError(e.message || t.error))
      .finally(() => setLoading(false));
  }, []);

  async function acceptPrivacy() {
    if (!privacyChecked) return;
    setWorking(true); setError('');
    try {
      await callEndpoint('saveConsent', { consentType: 'privacy_ack', granted: true, policyVersion: profile?.policyVersion });
      await callEndpoint('saveConsent', { consentType: 'terms_ack', granted: true, policyVersion: profile?.policyVersion });
      // Health-data consent remains a separate, optional consent. It is not
      // bundled with privacy acknowledgement and is not required while scanning is disabled.
      setProfile(p => p ? { ...p, privacyAcknowledged: true } : p);
    } catch (e: any) { setError(e.message || 'Consent could not be saved'); }
    finally { setWorking(false); }
  }

  async function loadAdminStats() {
    setWorking(true); setError('');
    try { setAdminStats(await callEndpoint('getAdminOverview')); setPage('admin'); }
    catch (e: any) { setError(e.message || 'Owner dashboard unavailable'); }
    finally { setWorking(false); }
  }

  async function deleteData() {
    if (!confirm(t.deleteConfirm)) return;
    setWorking(true); setError('');
    try {
      await callEndpoint('deleteMyData');
      setProfile(null);
      setMessage(t.deleted);
    } catch (e: any) { setError(e.message || 'Delete request failed'); }
    finally { setWorking(false); }
  }

  const navigation = [
    { id: 'home' as Page, icon: Home, label: t.home },
    { id: 'scan' as Page, icon: ScanLine, label: t.scanTab },
    { id: 'drugs' as Page, icon: Pill, label: t.drugTab },
    { id: 'schedule' as Page, icon: CalendarClock, label: t.scheduleTab },
    { id: 'profile' as Page, icon: UserRound, label: 'Profile' }
  ];

  if (loading) return <div className="loading-screen"><div className="brand-mark"><Pill /></div><p>{t.loading}</p></div>;

  return (
    <div className={`app ${rtl ? 'rtl' : ''}`}>
      <div className="aurora aurora-one" /><div className="aurora aurora-two" />
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark"><Pill size={22} /></div>
          <div><strong>RxORA <span>AI</span></strong><small>INTELLIGENT PRESCRIPTION COMPANION</small></div>
        </div>
        <button className="icon-button" onClick={() => setLang(rtl ? 'en' : 'ar')} aria-label="Change language"><Languages size={18}/></button>
      </header>

      {error && <div className="alert error">{error}</div>}
      {message && <div className="alert success">{message}</div>}

      {!profile?.privacyAcknowledged ? (
        <main className="consent-panel glass">
          <div className="eyebrow"><LockKeyhole size={15}/> RXORA PRIVACY GATE</div>
          <h1>{t.privacy}</h1>
          <p>{t.privacyText}</p>
          <label className="check-row"><input type="checkbox" checked={privacyChecked} onChange={e => setPrivacyChecked(e.target.checked)}/><span>{t.accept}</span></label>
          <p className="micro-note">Health-data processing requires a separate, feature-specific consent. RxORA will request it only when secure prescription processing is ready.</p>
          <button className="primary-button" disabled={!privacyChecked || working} onClick={acceptPrivacy}>{working ? t.loading : t.continue}<ChevronRight size={17}/></button>
        </main>
      ) : (
        <main>
          {page === 'home' && <>
            <section className="hero glass">
              <div className="eyebrow"><Sparkles size={14}/> AI-POWERED MEDICATION COMPANION</div>
              <h1>{t.welcome}</h1><p>{t.sub}</p>
              <button className="primary-button" onClick={() => setPage('scan')}><ScanLine size={18}/>{t.scan}<ChevronRight size={16}/></button>
              <div className="hero-orb"><Pill size={42}/></div>
            </section>
            <div className="section-title"><div><small>RXORA SERVICES</small><h2>Workspace</h2></div><Activity size={20}/></div>
            <div className="service-grid">
              <button className="service-card glass" onClick={() => setPage('scan')}><span className="service-icon teal"><FileText/></span><b>{t.scan}</b><small>Secure OCR workflow</small><ChevronRight className="card-arrow"/></button>
              <button className="service-card glass" onClick={() => setPage('drugs')}><span className="service-icon blue"><Pill/></span><b>{t.drugs}</b><small>Verified reference data</small><ChevronRight className="card-arrow"/></button>
              <button className="service-card glass" onClick={() => setPage('schedule')}><span className="service-icon violet"><Bell/></span><b>{t.schedule}</b><small>Personal reminders</small><ChevronRight className="card-arrow"/></button>
              <button className="service-card glass" onClick={() => setPage('profile')}><span className="service-icon amber"><ShieldCheck/></span><b>{t.profile}</b><small>Account controls</small><ChevronRight className="card-arrow"/></button>
            </div>
            <div className="safety-note glass"><ShieldCheck size={18}/><span>{t.notice}</span></div>
          </>}

          {page === 'scan' && <section className="content-panel glass"><div className="eyebrow"><ScanLine size={14}/> PRESCRIPTION READER</div><h1>{t.scan}</h1><p>{t.scanText}</p><div className="disabled-feature"><FileText size={34}/><b>{t.notReady}</b><small>Secure upload gateway · OCR · Human verification</small></div></section>}
          {page === 'drugs' && <section className="content-panel glass"><div className="eyebrow"><Pill size={14}/> MEDICATION KNOWLEDGE</div><h1>{t.drugs}</h1><p>{t.drugText}</p><div className="disabled-feature"><BookOpen size={34}/><b>{t.notReady}</b><small>Licensed drug data source pending</small></div></section>}
          {page === 'schedule' && <section className="content-panel glass"><div className="eyebrow"><Clock3 size={14}/> REMINDER CENTER</div><h1>{t.schedule}</h1><p>{t.reminderText}</p><div className="disabled-feature"><Bell size={34}/><b>{t.notReady}</b><small>Scheduler delivery validation pending</small></div></section>}
          {page === 'profile' && <section className="content-panel glass"><div className="eyebrow"><UserRound size={14}/> ACCOUNT CENTER</div><h1>{t.profile}</h1>
            <div className="setting-row"><UserRound/><span>{t.firstName}</span><b>{profile?.firstName || 'Telegram user'}</b></div>
            <div className="setting-row"><Globe2/><span>{t.language}</span><button onClick={() => setLang(rtl ? 'en' : 'ar')}>{t.language}</button></div>
            <div className="setting-row"><Clock3/><span>{t.timezone}</span><b>{profile?.timezone || 'UTC'}</b></div>
            <div className="setting-row"><BookOpen/><span>{t.sources}</span><b>Not connected</b></div>
            <div className="setting-row"><CircleHelp/><span>{t.help}</span><b>/help</b></div>
            <div className="setting-row"><Globe2/><span>{t.support}</span><a className="support-link" href={profile?.supportUrl || 'https://t.me/Farmosia'} target="_blank" rel="noreferrer">@{profile?.supportUsername || 'Farmosia'}</a></div>
            {profile?.isOwner && <button className="admin-button" disabled={working} onClick={loadAdminStats}><ShieldCheck size={16}/>{t.owner}</button>}
            <button className="danger-button" disabled={working} onClick={deleteData}><LockKeyhole size={16}/>{t.delete}</button>
          </section>}
          {page === 'admin' && profile?.isOwner && <section className="content-panel glass"><div className="eyebrow"><ShieldCheck size={14}/> OWNER ONLY</div><h1>{t.adminTitle}</h1><p>{t.adminHint}</p>{adminStats ? <div className="admin-stats">{Object.entries(adminStats).map(([key,value]) => <div className="admin-stat glass" key={key}><small>{key.replace(/([A-Z])/g, ' $1')}</small><strong>{String(value)}</strong></div>)}</div> : <p>{t.loading}</p>}<button className="secondary-button" onClick={() => setPage('profile')}>{t.back}</button></section>}
        </main>
      )}

      <footer className="bottom-nav glass">
        {navigation.map(({id, icon: Icon, label}) => <button key={id} className={page === id ? 'active' : ''} onClick={() => {setPage(id); setError(''); setMessage('');}}><Icon size={19}/><small>{label}</small></button>)}
      </footer>
    </div>
  );
}
