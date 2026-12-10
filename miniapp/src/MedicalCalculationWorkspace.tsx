import { Children, isValidElement, useEffect, useId, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Activity, AlertTriangle, Calculator, Check, Clock3, Download, FileText, FlaskConical, Gauge, History, RotateCcw, Ruler, Save, ShieldAlert, Syringe, Delete, X, UserRound, Pill, ClipboardList, Info, ChevronRight, ChevronDown } from 'lucide-react';
import { applyNumericKeypadKey, sanitizeNumericInput } from './medical/numeric-keypad.js';
import { getMedicalTrustSnapshot } from './medical/trust-layer.js';
import {
  calculateDilution, calculateDose, calculateInfusionRate, calculateMedicationInfusion,
  convertMedicalUnit, MEDICAL_ENGINE_VERSION,
  type MedicalUnit
} from './medical/calculations.js';

export type CalculationHistoryEntry = {
  id: string;
  kind: 'dose' | 'unit' | 'infusion' | 'medication-infusion' | 'dilution';
  title: string;
  createdAt: string;
  formula: string;
  values: Array<{ label: string; value: string }>;
};

type Props = {
  rtl: boolean;
  theme: 'dark' | 'light' | 'black';
  history: CalculationHistoryEntry[];
  onAddHistory: (entry: CalculationHistoryEntry) => void;
  onClearHistory: () => void;
};

type Tab = 'dose' | 'units' | 'iv' | 'dilution' | 'review' | 'history';
type Evaluation<T> = { result: T | null; error: string | null };

const massUnitOptions: Array<{ value: MedicalUnit; label: string }> = [
  { value: 'mcg', label: 'mcg (µg)' }, { value: 'mg', label: 'mg' },
  { value: 'g', label: 'g' }, { value: 'kg', label: 'kg' }
];
const volumeUnitOptions: Array<{ value: MedicalUnit; label: string }> = [
  { value: 'uL', label: 'µL' }, { value: 'mL', label: 'mL' }, { value: 'L', label: 'L' }
];

function numberOrNull(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function evaluate<T>(ready: boolean, callback: () => T, missing: string): Evaluation<T> {
  if (!ready) return { result: null, error: null };
  try { return { result: callback(), error: null }; }
  catch (error) { return { result: null, error: error instanceof Error ? error.message : missing }; }
}

function format(value: number, digits = 3): string {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(value);
}

function localizedMedicalError(error: string, rtl: boolean): string {
  if (!rtl) return error;
  const rules: Array<[RegExp, string]> = [
    [/Measured weight \(kg\)/i, 'الوزن المقاس (كغم)'],
    [/Prescribed amount \(mg\/kg\)/i, 'الجرعة الموصوفة (ملغم/كغم)'],
    [/Product strength \(mg\)/i, 'كمية الدواء في المستحضر (ملغم)'],
    [/Product volume \(mL\)/i, 'حجم المستحضر (مل)'],
    [/Administrations per day/i, 'عدد مرات الإعطاء يومياً'],
    [/Maximum single dose/i, 'الحد الأقصى للجرعة الواحدة'],
    [/Maximum daily dose/i, 'الحد الأقصى اليومي'],
    [/Drop factor/i, 'عامل التنقيط'],
    [/Duration unit/i, 'وحدة المدة'],
    [/Duration/i, 'المدة'],
    [/Stock concentration/i, 'تركيز المحلول الأصلي'],
    [/Target concentration/i, 'التركيز المطلوب'],
    [/Final volume/i, 'الحجم النهائي'],
    [/Medicine amount/i, 'كمية الدواء'],
    [/Prescribed rate/i, 'معدل التسريب الموصوف'],
    [/Calculated flow rate/i, 'معدل التدفق المحسوب'],
    [/Calculated drop rate/i, 'معدل القطرات المحسوب']
  ];
  let result = error;
  for (const [pattern, translation] of rules) result = result.replace(pattern, translation);
  result = result.replace(/must be a finite number greater than zero/i, 'يجب أن تكون القيمة رقماً أكبر من صفر')
    .replace(/must be a whole number from 1 to 24/i, 'يجب إدخال عدد صحيح من 1 إلى 24')
    .replace(/is outside the supported numeric range/i, 'القيمة خارج النطاق الحسابي المدعوم')
    .replace(/Dose basis must be mg\/kg\/dose or mg\/kg\/day/i, 'يجب اختيار أساس جرعة صحيح')
    .replace(/Target concentration cannot be higher than the stock concentration for a dilution/i, 'لا يمكن أن يكون التركيز النهائي أعلى من تركيز المحلول الأصلي في عملية التخفيف')
    .replace(/Units must belong to the same dimension \(mass or volume\)/i, 'يجب اختيار وحدتين من البعد نفسه: الكتلة أو الحجم');
  return result;
}

function downloadCsv(history: CalculationHistoryEntry[]) {
  const rows = [
    ['created_at', 'calculation_type', 'title', 'formula', 'field', 'value'],
    ...history.flatMap(entry => entry.values.map(item => [entry.createdAt, entry.kind, entry.title, entry.formula, item.label, item.value]))
  ];
  const csv = rows.map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `rxora-calculation-report-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function NumericKeypad({ label, value, unit, integerOnly, rtl, theme, canNext, onChange, onClose, onNext, onUseDevice }: {
  label: string; value: string; unit?: string; integerOnly: boolean; rtl: boolean; theme: 'dark' | 'light' | 'black'; canNext: boolean;
  onChange: (next: string) => void; onClose: () => void; onNext: () => void; onUseDevice: () => void;
}) {
  const append = (key: string) => {
    onChange(applyNumericKeypadKey(value, key, { integerOnly, maxLength: 14 }));
  };
  const keys = ['1','2','3','4','5','6','7','8','9', 'backspace','0', ...(integerOnly ? [''] : ['.'])];
  return createPortal(<div className={`rx-keypad-backdrop ${theme}`} role="presentation" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="rx-keypad-sheet" role="dialog" aria-modal="true" aria-label={rtl ? 'لوحة إدخال RxORA' : 'RxORA numeric keypad'} onKeyDown={event => { if (event.key === 'Escape') onClose(); }}>
      <header className="rx-keypad-header"><div><small>{rtl ? 'إدخال رقمي آمن' : 'RXORA NUMERIC INPUT'}</small><b>{label}</b></div><button type="button" className="icon-button" onClick={onClose} aria-label={rtl ? 'إغلاق' : 'Close'}><X size={18}/></button></header>
      <div className="rx-keypad-display" aria-live="polite"><strong dir="ltr">{value || '—'}</strong>{unit && <span dir="ltr">{unit}</span>}</div>
      <div className="rx-keypad-grid" dir="ltr">{keys.map((key, index) => key ? <button type="button" key={`${key}-${index}`} className={key === 'backspace' ? 'utility' : ''} onClick={() => append(key)}>{key === 'backspace' ? <Delete size={21}/> : key}</button> : <span key={`blank-${index}`} />)}</div>
      <div className="rx-keypad-actions"><button type="button" className="rx-keypad-device" onClick={onUseDevice}>{rtl ? 'لوحة الهاتف' : 'Phone keyboard'}</button><button type="button" className="rx-keypad-clear" onClick={() => append('clear')}>{rtl ? 'مسح' : 'Clear'}</button><button type="button" className="rx-keypad-next" onClick={onNext} disabled={!canNext}>{rtl ? 'الحقل التالي' : 'Next field'}</button><button type="button" className="primary-button" onClick={onClose}><Check size={16}/>{rtl ? 'تم' : 'Done'}</button></div>
    </section>
  </div>, document.body);
}

function Field({ label, value, onChange, unit, step = 'any', placeholder = '—', rtl = false, theme = 'dark' }: {
  label: string; value: string; onChange: (value: string) => void; unit?: string; step?: string; placeholder?: string; rtl?: boolean; theme?: 'dark' | 'light' | 'black';
}) {
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [nativeKeyboard, setNativeKeyboard] = useState(false);
  const [canNextField, setCanNextField] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const integerOnly = step === '1';

  const visibleNumericInputs = () => Array.from(document.querySelectorAll<HTMLInputElement>('.medical-number-shell input')).filter(input => {
    if (!input.isConnected || input.disabled || input.getClientRects().length === 0) return false;
    if (input.closest('[hidden], [aria-hidden="true"]')) return false;
    const style = window.getComputedStyle(input);
    return style.display !== 'none' && style.visibility !== 'hidden';
  });

  const findNextNumericField = () => {
    const inputs = visibleNumericInputs();
    const current = inputRef.current;
    const currentIndex = current ? inputs.indexOf(current) : -1;
    return currentIndex >= 0 ? inputs[currentIndex + 1] ?? null : null;
  };

  const revealActiveField = (target: HTMLInputElement | null = inputRef.current) => {
    if (!target) return;
    window.requestAnimationFrame(() => {
      if (!target.isConnected) return;
      target.focus({ preventScroll: true });
      const field = rootRef.current;
      if (!field) return;
      const rect = field.getBoundingClientRect();
      // The keypad occupies the lower part of the viewport. Keep the active
      // field label and input in the unobstructed upper area while it is open.
      const safeVisibleBottom = window.innerHeight * 0.36;
      if (rect.top < 12 || rect.bottom > safeVisibleBottom) {
        field.scrollIntoView({ block: 'start', inline: 'nearest', behavior: 'smooth' });
      }
    });
  };

  const openKeypad = () => {
    setNativeKeyboard(false);
    setCanNextField(Boolean(findNextNumericField()));
    setKeyboardOpen(true);
    revealActiveField();
  };

  // Each field can be activated by the previous field's Next button. A direct
  // event avoids relying on synthetic .click() calls between separate React
  // component states, which proved unreliable on mobile WebViews.
  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    const activate = () => {
      setNativeKeyboard(false);
      setCanNextField(Boolean(findNextNumericField()));
      setKeyboardOpen(true);
      revealActiveField(input);
    };
    input.addEventListener('rxora:activate-numeric-field', activate);
    return () => input.removeEventListener('rxora:activate-numeric-field', activate);
  }, []);

  const openNextNumericField = () => {
    const next = findNextNumericField();
    if (!next) {
      setCanNextField(false);
      return;
    }
    setKeyboardOpen(false);
    window.requestAnimationFrame(() => {
      if (next.isConnected) next.dispatchEvent(new Event('rxora:activate-numeric-field'));
    });
  };

  const useDeviceKeyboard = () => {
    setKeyboardOpen(false);
    setNativeKeyboard(true);
    window.requestAnimationFrame(() => inputRef.current?.focus());
  };

  return <div className={`field-label medical-numeric-field ${keyboardOpen ? 'is-keypad-active' : ''}`} ref={rootRef}>
    <span>{label}</span>
    <div className="medical-number-shell">
      <input ref={inputRef} type="text" min="0" inputMode={nativeKeyboard ? 'decimal' : 'none'} readOnly={!nativeKeyboard}
        value={value} onClick={() => { if (!nativeKeyboard) openKeypad(); }}
        maxLength={14} onChange={event => onChange(sanitizeNumericInput(event.target.value, { integerOnly, maxLength: 14, previousValue: value }))} placeholder={placeholder} aria-label={label}/>
      {unit && <i>{unit}</i>}
      <button type="button" className="medical-keypad-trigger" onClick={openKeypad} aria-label={rtl ? `فتح لوحة الأرقام: ${label}` : `Open numeric keypad: ${label}`}><Calculator size={16}/></button>
    </div>
    {nativeKeyboard && <button type="button" className="medical-entry-mode" onClick={() => { setNativeKeyboard(false); openKeypad(); }}>{rtl ? 'العودة إلى لوحة RxORA' : 'Use RxORA keypad'}</button>}
    {keyboardOpen && <NumericKeypad label={label} value={value} unit={unit} integerOnly={integerOnly} rtl={rtl} theme={theme} canNext={canNextField} onChange={onChange} onClose={() => setKeyboardOpen(false)} onNext={openNextNumericField} onUseDevice={useDeviceKeyboard}/ >}
  </div>;
}
function TextField({ label, value, onChange, placeholder = '' }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string }) {
  return <label className="field-label"><span>{label}</span><input type="text" value={value} onChange={event => onChange(event.target.value)} placeholder={placeholder}/></label>;
}

function SelectField({ label, value, onChange, children }: {
  label: string; value: string; onChange: (value: string) => void; children: ReactNode;
}) {
  type OptionProps = { value?: string | number; children?: ReactNode; disabled?: boolean };
  const options = Children.toArray(children).filter(isValidElement).map(option => option as ReactElement<OptionProps>);
  const selected = options.find(option => String(option.props.value ?? '') === value);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    const parentPanel = rootRef.current?.closest('.medical-disclosure, .medical-context-card');
    parentPanel?.classList.add('has-open-select');
    const closeOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      parentPanel?.classList.remove('has-open-select');
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  return <div className={`field-label medical-select-field ${open ? 'is-open' : ''}`} ref={rootRef}>
    <span>{label}</span>
    <div className="medical-select-shell">
      <button type="button" className={`medical-select-trigger ${open ? 'is-open' : ''}`} aria-label={label} aria-haspopup="true" aria-expanded={open} aria-controls={listId} onClick={() => setOpen(current => !current)}>
        <span>{selected?.props.children ?? '—'}</span><ChevronDown size={16}/>
      </button>
      {open && <div className="medical-select-options" id={listId} role="group" aria-label={label}>
        {options.map((option, index) => {
          const optionValue = String(option.props.value ?? '');
          const chosen = optionValue === value;
          return <button type="button" key={`${optionValue}-${index}`} className={`medical-select-option ${chosen ? 'selected' : ''}`} aria-pressed={chosen} disabled={option.props.disabled} onClick={() => { onChange(optionValue); setOpen(false); }}>
            <span>{option.props.children}</span>{chosen && <Check size={15}/>}
          </button>;
        })}
      </div>}
    </div>
  </div>;
}

function ResultTile({ label, value, unit, featured = false }: { label?: string; value: string; unit?: string; featured?: boolean }) {
  return <div className={`result-tile ${featured ? 'highlight' : ''}`}><small>{label}</small><strong>{value} {unit && <i>{unit}</i>}</strong></div>;
}

export default function MedicalCalculationWorkspace({ rtl, theme, history, onAddHistory, onClearHistory }: Props) {
  const [tab, setTab] = useState<Tab>('dose');
  const toolPickerRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const closeToolPickerOutside = (event: PointerEvent) => {
      const picker = toolPickerRef.current;
      if (picker?.open && !picker.contains(event.target as Node)) picker.open = false;
    };
    const closeToolPickerOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && toolPickerRef.current?.open) toolPickerRef.current.open = false;
    };
    document.addEventListener('pointerdown', closeToolPickerOutside);
    document.addEventListener('keydown', closeToolPickerOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeToolPickerOutside);
      document.removeEventListener('keydown', closeToolPickerOnEscape);
    };
  }, []);
  const trustSnapshot = useMemo(() => getMedicalTrustSnapshot(), []);
  const [feedback, setFeedback] = useState('');
  const [contextOpen, setContextOpen] = useState(false);
  const [openReviewSection, setOpenReviewSection] = useState<string | null>('patient');
  const [patientAge, setPatientAge] = useState('');
  const [patientAgeUnit, setPatientAgeUnit] = useState<'years' | 'months' | 'days'>('years');
  const [patientHeight, setPatientHeight] = useState('');
  const [patientSex, setPatientSex] = useState('');
  const [patientAlias, setPatientAlias] = useState('');
  const [allergyDetails, setAllergyDetails] = useState('');
  const [allergyStatus, setAllergyStatus] = useState('unknown');
  const [currentMedications, setCurrentMedications] = useState('');
  const [comorbidityNotes, setComorbidityNotes] = useState('');
  const [kidneyContext, setKidneyContext] = useState('unknown');
  const [liverContext, setLiverContext] = useState('unknown');
  const [pregnancyContext, setPregnancyContext] = useState('unknown');
  const [breastfeedingContext, setBreastfeedingContext] = useState('unknown');
  const [medication, setMedication] = useState({ name: '', ingredient: '', strength: '', form: '', route: '', indication: '', prescribedText: '' });
  const [patientAgeGroup, setPatientAgeGroup] = useState('');
  const [patientContext, setPatientContext] = useState<Record<string, boolean>>({ pregnancy: false, breastfeeding: false, kidney: false, liver: false, diabetes: false, hypertension: false, heart: false, asthma: false, epilepsy: false, immunocompromised: false, allergy: false, otherCondition: false });
  const [dose, setDose] = useState({ weight: '', amount: '', basis: 'mg/kg/dose' as 'mg/kg/dose' | 'mg/kg/day', strength: '', productMl: '', frequency: '', maxSingle: '', maxDaily: '' });
  const [unit, setUnit] = useState({ value: '', dimension: 'mass' as 'mass' | 'volume', from: 'mg' as MedicalUnit, to: 'mcg' as MedicalUnit });
  const [fluid, setFluid] = useState({ volume: '', duration: '', durationUnit: 'hours' as 'hours' | 'minutes', dropFactor: '' });
  const [medInfusion, setMedInfusion] = useState({ amount: '', volume: '', rate: '' });
  const [dilution, setDilution] = useState({ stock: '', target: '', finalVolume: '' });

  const t = rtl ? {
    title: 'مركز الحسابات الطبية', subtitle: 'محرك حسابات رياضي مستقل. لا يختار دواءً ولا يوصي بجرعة علاجية.', toolPicker: 'الأداة الحالية', unitDimension: 'نوع الوحدة', massUnits: 'الكتلة', volumeUnits: 'الحجم', unitConversionHint: 'اختر وحدات من النوع نفسه. لا يمكن التحويل بين الكتلة والحجم مباشرةً دون تركيز يربط بينهما.', reviewStatus: 'ملخص المراجعة',
    dose: 'حساب الجرعة', units: 'تحويل الوحدات', iv: 'التسريب الوريدي', dilution: 'التخفيف', history: 'السجل والتقارير',
    weight: 'الوزن المقاس فعلياً', prescribed: 'الجرعة الموصوفة', basis: 'أساس الجرعة', perDose: 'ملغم/كغم لكل جرعة', perDay: 'ملغم/كغم يومياً',
    strength: 'كمية الدواء في العبوة', productVolume: 'حجم المستحضر المكتوب', frequency: 'عدد الجرعات يومياً', maxSingle: 'الحد الأقصى للجرعة الواحدة (اختياري)', maxDaily: 'الحد الأقصى اليومي (اختياري)',
    calculate: 'النتيجة الحسابية', mgDose: 'الكمية لكل جرعة', mlDose: 'الحجم لكل جرعة', mgDay: 'المجموع اليومي', concentration: 'التركيز المحسوب', formula: 'المعادلة', addHistory: 'حفظ في سجل الجلسة',
    noResult: 'أدخل القيم المطلوبة لعرض الحساب.', invalid: 'تحقق من القيم والوحدات المدخلة.', doseNotice: 'استخدم فقط الجرعة المكتوبة مسبقاً من مختص. الحدود القصوى المدخلة لا تثبت سلامة الجرعة.',
    from: 'من وحدة', to: 'إلى وحدة', value: 'القيمة', converted: 'القيمة المحوّلة',
    fluidTitle: 'معدل السوائل', volume: 'الحجم الكلي', duration: 'المدة', hours: 'ساعات', minutes: 'دقائق', dropFactor: 'عامل التنقيط (قطرة/مل) — اختياري', rate: 'معدل المضخة', drops: 'قطرات/دقيقة',
    medTitle: 'تحويل معدل تسريب دواء موصوف', medicineAmount: 'كمية الدواء في المحلول', finalVolume: 'الحجم النهائي للمحلول', prescribedRate: 'المعدل الموصوف (ملغم/ساعة)',
    stock: 'تركيز المحلول الأصلي (ملغم/مل)', target: 'التركيز المطلوب (ملغم/مل)', final: 'الحجم النهائي (مل)', stockVolume: 'حجم المحلول الأصلي', diluentVolume: 'حجم المخفف الحسابي',
    safetyTitle: 'تنبيه السلامة', doseSafety: 'حساب رياضي فقط وليس تحققاً من ملاءمة الجرعة أو الدواء أو الطريق أو الفاصل الزمني.', ivSafety: 'لا يختار النظام نوع السائل أو معدل العلاج. تحقق من الأمر الطبي ومضخة التسريب وسياسة المؤسسة.',
    dilutionSafety: 'هذه معادلة تخفيف عامة فقط. ليست بروتوكول إعادة تحضير دواء ولا تحدد المذيب أو التوافق أو الثبات أو التعقيم.',
    historyTitle: 'سجل هذه الجلسة', emptyHistory: 'لا توجد حسابات محفوظة في هذه الجلسة.', sessionOnly: 'السجل مؤقت داخل الجلسة الحالية ولا يُرفع إلى الخادم ولا يُحفظ بعد إغلاق التطبيق.', export: 'تصدير CSV', clear: 'مسح السجل', exportWarning: 'قد يتضمن التقرير بيانات صحية حساسة. احفظه في مكان آمن. هل تريد التصدير؟', clearWarning: 'هل تريد مسح سجل الحسابات الحالي؟',
    doseUnitPerDose: 'ملغم/كغم/جرعة', doseUnitPerDay: 'ملغم/كغم/يوم', dropBelowOne: 'معدل القطرات الحسابي أقل من قطرة واحدة في الدقيقة. لا يمكن ضبطه كعدد قطرات؛ لا تقرّبه تلقائياً ولا تعتمد عليه كإعداد عملي.', dropFractional: 'الناتج الحسابي يتضمن جزءاً من قطرة. لا يمكن عدّ أجزاء القطرات ولا يجوز تقريب المعدل تلقائياً؛ راجع وسيلة الإعطاء والبروتوكول.', patientSection: 'بيانات المريض', medicationSection: 'بيانات الدواء والوصفة', healthSection: 'السياق الصحي', completeLabel: 'مكتمل', missingLabel: 'ناقص', ageItem: 'العمر أو الفئة العمرية', weightItem: 'الوزن المقاس', heightItem: 'الطول', allergyItem: 'حالة الحساسية', medsItem: 'الأدوية الحالية', nameItem: 'اسم الدواء', ingredientItem: 'المادة الفعالة', strengthItem: 'التركيز', formItem: 'الشكل الصيدلاني', routeItem: 'طريق الإعطاء', indicationItem: 'الاستطباب', prescriptionItem: 'تعليمات الوصفة', kidneyItem: 'سياق الكلى', liverItem: 'سياق الكبد', pregnancyItem: 'الحمل', breastfeedingItem: 'الرضاعة', completenessDisclaimer: 'هذه مؤشرات اكتمال للبيانات المدخلة فقط، وليست تقييماً سريرياً أو دليلاً على سلامة الدواء.', limitNotChecked: 'لم يُدخل حد أقصى؛ لم يتم فحص هذا الحد.', limitWithin: 'الحساب لا يتجاوز الحد الذي أدخلته فقط؛ هذا لا يثبت السلامة السريرية.', limitExceeded: 'تجاوز الحد الذي أدخلته. أوقف الحساب وراجع الأمر والمصدر.', saved: 'أُضيف الحساب إلى سجل الجلسة.', engine: 'إصدار المحرك',
    sameDimension: 'يجب اختيار وحدتين من البعد نفسه (كتلة أو حجم).',
    review: 'مراجعة المريض والدواء', contextTitle: 'سياق المريض', ageGroup: 'الفئة العمرية', age: 'العمر', years: 'سنوات', months: 'أشهر', days: 'أيام', newborn: 'حديث الولادة', infant: 'رضيع', child: 'طفل', adolescent: 'مراهق', adult: 'بالغ', elderly: 'كبير السن', contextHint: 'هذه البيانات سياقية فقط؛ لا تُستخدم لتشخيص الحالة أو تحديد جرعة علاجية.', pregnancy: 'الحمل', breastfeeding: 'الرضاعة الطبيعية', kidney: 'سياق الكلى', liver: 'سياق الكبد', diabetes: 'السكري', hypertension: 'ارتفاع ضغط الدم', heart: 'مرض قلبي', asthma: 'الربو', epilepsy: 'الصرع', immunocompromised: 'ضعف المناعة', allergy: 'وجود حساسية', otherCondition: 'حالة أخرى', patientInfo: 'معلومات المريض', medicationInfo: 'معلومات الدواء والوصفة', patientAlias: 'اسم مختصر أو رمز للمريض', height: 'الطول', sex: 'الجنس (عند الحاجة)', allergies: 'الحساسية المعروفة والتفاصيل', currentMeds: 'الأدوية الحالية', comorbidities: 'الأمراض والحالات المصاحبة', kidneyStatus: 'سياق وظائف الكلى', liverStatus: 'سياق وظائف الكبد', pregnancyStatus: 'حالة الحمل', breastfeedingStatus: 'حالة الرضاعة', medicationName: 'اسم الدواء', ingredient: 'المادة الفعالة', productForm: 'الشكل الصيدلاني', route: 'طريق الإعطاء المكتوب', indication: 'الاستطباب المكتوب', prescribedText: 'تعليمات الوصفة كما كُتبت', unknown: 'غير معروف / لم يُسجّل', noKnown: 'لا توجد مشكلة معروفة مُبلّغ عنها', reportedIssue: 'توجد مشكلة مُبلّغ عنها — تحتاج مراجعة', notApplicable: 'لا ينطبق', pregnantYes: 'يوجد حمل', pregnantNo: 'لا يوجد حمل مُبلّغ عنه', breastfeedingYes: 'توجد رضاعة طبيعية', breastfeedingNo: 'لا توجد رضاعة طبيعية مُبلّغ عنها', allergyStatus: 'حالة الحساسية', female: 'أنثى', male: 'ذكر', unspecified: 'غير محدد', oral: 'فموي', ivRoute: 'وريدي', imRoute: 'عضلي', topical: 'موضعي', otherRoute: 'آخر / غير محدد', tablet: 'أقراص', capsule: 'كبسولات', liquid: 'محلول / شراب', injection: 'حقن', otherForm: 'أخرى / غير محدد', reviewCoverage: 'حالة اكتمال المدخلات', entered: 'تم الإدخال', missing: 'غير مدخل', sourceUnavailable: 'لم يتم ربط قاعدة أدوية سريرية موثوقة بعد؛ لم تُنفّذ مراجعة التداخلات أو الموانع أو سلامة الدواء.', notClinicalReview: 'اكتمال الحقول لا يعني أن المريض أو الدواء قد تم التحقق منهما طبياً.', localOnly: 'هذه المعلومات محلية ومؤقتة داخل الجلسة الحالية، ولا يتم رفعها أو حفظها في ملف دائم.', inputCompleteness: 'اكتمال الإدخال', clinicalVerification: 'التحقق السريري', notPerformed: 'لم يُنفّذ', notConnected: 'المصدر غير متصل', openReview: 'فتح مراجعة المريض والدواء', patientSaved: 'تم حفظ تفاصيل المراجعة مؤقتاً في هذه الجلسة.',
  } : {
    title: 'Medical Calculation Center', subtitle: 'A deterministic arithmetic engine. It does not select medicines or recommend treatment doses.', toolPicker: 'Current tool', unitDimension: 'Unit category', massUnits: 'Mass', volumeUnits: 'Volume', unitConversionHint: 'Choose units from the same category. Mass and volume cannot be converted directly without a concentration linking them.', reviewStatus: 'Review overview',
    dose: 'Dose calculation', units: 'Unit converter', iv: 'IV & infusion', dilution: 'Dilution', history: 'History & reports',
    weight: 'Measured actual weight', prescribed: 'Prescribed amount', basis: 'Dose basis', perDose: 'mg/kg per dose', perDay: 'mg/kg per day',
    strength: 'Medicine amount in product', productVolume: 'Labeled product volume', frequency: 'Administrations per day', maxSingle: 'Maximum single dose (optional)', maxDaily: 'Maximum daily dose (optional)',
    calculate: 'Calculated result', mgDose: 'Amount per dose', mlDose: 'Volume per dose', mgDay: 'Total per day', concentration: 'Calculated concentration', formula: 'Formula', addHistory: 'Save to session history',
    noResult: 'Enter the required values to display a calculation.', invalid: 'Check the entered values and units.', doseNotice: 'Use only an amount already prescribed by a qualified professional. Entered maximums do not establish clinical safety.',
    from: 'From unit', to: 'To unit', value: 'Value', converted: 'Converted value',
    fluidTitle: 'Fluid flow rate', volume: 'Total volume', duration: 'Duration', hours: 'Hours', minutes: 'Minutes', dropFactor: 'Drop factor (gtt/mL) — optional', rate: 'Pump rate', drops: 'Drops/minute',
    medTitle: 'Convert an already-prescribed medication infusion rate', medicineAmount: 'Medicine amount in solution', finalVolume: 'Final solution volume', prescribedRate: 'Prescribed rate (mg/hour)',
    stock: 'Stock concentration (mg/mL)', target: 'Target concentration (mg/mL)', final: 'Final volume (mL)', stockVolume: 'Stock solution volume', diluentVolume: 'Calculated diluent volume',
    safetyTitle: 'Safety notice', doseSafety: 'Arithmetic only. This does not verify medicine, dose appropriateness, route, interval or duration.', ivSafety: 'The tool does not select a fluid or therapeutic rate. Verify the order, infusion pump and local policy.',
    dilutionSafety: 'General dilution equation only. This is not a medicine reconstitution protocol and does not determine diluent, compatibility, stability or sterility.',
    historyTitle: 'This-session history', emptyHistory: 'No calculations have been saved in this session.', sessionOnly: 'History is temporary in this session. It is not uploaded to the server and is not retained after the app closes.', export: 'Export CSV', clear: 'Clear history', exportWarning: 'The report may contain sensitive health information. Store it securely. Continue with export?', clearWarning: 'Clear the current calculation history?',
    dropsMath: 'Mathematical drop rate', requiredMissing: 'Complete these required fields to calculate:', manualLimitNotice: 'Maximum values are manually entered comparison limits only. They are not verified against a drug database or approved by RxORA.', dropBelowOne: 'The mathematical drop rate is below one drop per minute. It cannot be set as a whole drop count. Do not round it automatically or use it as an operational setting.', dropFractional: 'The mathematical result contains a fraction of a drop. Fractional drops cannot be counted; do not round the rate automatically. Verify the delivery method and approved protocol.', patientSection: 'Patient information', medicationSection: 'Medication & prescription', healthSection: 'Health context', completeLabel: 'Complete', missingLabel: 'Missing', ageItem: 'Age or age group', weightItem: 'Measured weight', heightItem: 'Height', allergyItem: 'Allergy status', medsItem: 'Current medications', nameItem: 'Medication name', ingredientItem: 'Active ingredient', strengthItem: 'Labeled strength', formItem: 'Dosage form', routeItem: 'Prescribed route', indicationItem: 'Indication', prescriptionItem: 'Prescription instructions', kidneyItem: 'Kidney context', liverItem: 'Liver context', pregnancyItem: 'Pregnancy', breastfeedingItem: 'Breastfeeding', completenessDisclaimer: 'These indicators measure entered information only. They are not a clinical assessment or evidence of medication safety.', limitNotChecked: 'No maximum entered; this limit was not checked.', limitWithin: 'The result is within the limit you entered only; this does not establish clinical safety.', limitExceeded: 'The entered limit was exceeded. Stop and verify the order and reference.', saved: 'Calculation added to this session history.', engine: 'Engine version',
    sameDimension: 'Choose units from the same dimension (mass or volume).',
    review: 'Patient & medication review', contextTitle: 'Patient context', ageGroup: 'Age group', age: 'Age', years: 'Years', months: 'Months', days: 'Days', newborn: 'Newborn', infant: 'Infant', child: 'Child', adolescent: 'Adolescent', adult: 'Adult', elderly: 'Elderly', contextHint: 'These fields provide context only. They do not diagnose or select a treatment dose.', pregnancy: 'Pregnancy', breastfeeding: 'Breastfeeding', kidney: 'Kidney context', liver: 'Liver context', diabetes: 'Diabetes', hypertension: 'Hypertension', heart: 'Heart condition', asthma: 'Asthma', epilepsy: 'Epilepsy', immunocompromised: 'Immunocompromised', allergy: 'Known allergy', otherCondition: 'Other condition', patientInfo: 'Patient information', medicationInfo: 'Medication & prescription information', patientAlias: 'Patient label or alias', height: 'Height', sex: 'Sex (when relevant)', allergies: 'Known allergies and details', currentMeds: 'Current medications', comorbidities: 'Comorbidities and relevant conditions', kidneyStatus: 'Kidney function context', liverStatus: 'Liver function context', pregnancyStatus: 'Pregnancy status', breastfeedingStatus: 'Breastfeeding status', medicationName: 'Medication name', ingredient: 'Active ingredient', productForm: 'Dosage form', route: 'Prescribed route', indication: 'Documented indication', prescribedText: 'Prescription instructions as written', unknown: 'Unknown / not recorded', noKnown: 'No known issue reported', reportedIssue: 'Issue reported — review required', notApplicable: 'Not applicable', pregnantYes: 'Pregnancy reported', pregnantNo: 'No pregnancy reported', breastfeedingYes: 'Breastfeeding reported', breastfeedingNo: 'No breastfeeding reported', allergyStatus: 'Allergy status', female: 'Female', male: 'Male', unspecified: 'Not specified', oral: 'Oral', ivRoute: 'IV', imRoute: 'IM', topical: 'Topical', otherRoute: 'Other / unspecified', tablet: 'Tablet', capsule: 'Capsule', liquid: 'Solution / liquid', injection: 'Injection', otherForm: 'Other / unspecified', reviewCoverage: 'Input completeness', entered: 'Entered', missing: 'Missing', sourceUnavailable: 'No trusted clinical drug database is connected. Interactions, contraindications and medication safety have not been checked.', notClinicalReview: 'Complete fields do not mean the patient or medication has been clinically verified.', localOnly: 'These details remain temporary in this session. They are not uploaded or saved to a persistent patient record.', inputCompleteness: 'Input completeness', clinicalVerification: 'Clinical verification', notPerformed: 'Not performed', notConnected: 'Source not connected', openReview: 'Open patient & medication review', patientSaved: 'Review details saved temporarily in this session.',
  };

  const doseEval = useMemo(() => evaluate(
    [dose.weight, dose.amount, dose.strength, dose.productMl, dose.frequency].every(value => value.trim() !== ''),
    () => calculateDose({
      measuredWeightKg: Number(dose.weight), prescribedAmountMgKg: Number(dose.amount), basis: dose.basis,
      productStrengthMg: Number(dose.strength), productVolumeMl: Number(dose.productMl), administrationsPerDay: Number(dose.frequency),
      maximumSingleDoseMg: numberOrNull(dose.maxSingle), maximumDailyDoseMg: numberOrNull(dose.maxDaily)
    }), t.invalid
  ), [dose, t.invalid]);
  const doseMissingInputs = [
    { label: t.weight, complete: dose.weight.trim() !== '' },
    { label: t.prescribed, complete: dose.amount.trim() !== '' },
    { label: t.frequency, complete: dose.frequency.trim() !== '' },
    { label: t.strength, complete: dose.strength.trim() !== '' },
    { label: t.productVolume, complete: dose.productMl.trim() !== '' }
  ].filter(item => !item.complete).map(item => item.label);

  const unitEval = useMemo(() => evaluate(unit.value.trim() !== '', () => ({
    value: convertMedicalUnit(Number(unit.value), unit.from, unit.to), from: unit.from, to: unit.to
  }), t.invalid), [unit, t.invalid]);

  const fluidEval = useMemo(() => evaluate(
    fluid.volume.trim() !== '' && fluid.duration.trim() !== '',
    () => calculateInfusionRate({ volumeMl: Number(fluid.volume), duration: Number(fluid.duration), durationUnit: fluid.durationUnit, dropFactorGttPerMl: numberOrNull(fluid.dropFactor) }),
    t.invalid
  ), [fluid, t.invalid]);

  const medicationInfusionEval = useMemo(() => evaluate(
    medInfusion.amount.trim() !== '' && medInfusion.volume.trim() !== '' && medInfusion.rate.trim() !== '',
    () => calculateMedicationInfusion({ medicineAmountMg: Number(medInfusion.amount), finalSolutionVolumeMl: Number(medInfusion.volume), prescribedRateMgPerHour: Number(medInfusion.rate) }),
    t.invalid
  ), [medInfusion, t.invalid]);

  const dilutionEval = useMemo(() => evaluate(
    dilution.stock.trim() !== '' && dilution.target.trim() !== '' && dilution.finalVolume.trim() !== '',
    () => calculateDilution({ stockConcentrationMgPerMl: Number(dilution.stock), targetConcentrationMgPerMl: Number(dilution.target), finalVolumeMl: Number(dilution.finalVolume) }),
    t.invalid
  ), [dilution, t.invalid]);

  const patientCompletionItems = [
    { label: t.ageItem, complete: Boolean(patientAge.trim() || patientAgeGroup) },
    { label: t.weightItem, complete: Boolean(dose.weight.trim()) },
    { label: t.heightItem, complete: Boolean(patientHeight.trim()) },
    { label: t.allergyItem, complete: allergyStatus !== 'unknown' },
    { label: t.medsItem, complete: Boolean(currentMedications.trim()) }
  ];
  const medicationCompletionItems = [
    { label: t.nameItem, complete: Boolean(medication.name.trim()) },
    { label: t.ingredientItem, complete: Boolean(medication.ingredient.trim()) },
    { label: t.strengthItem, complete: Boolean(medication.strength.trim()) },
    { label: t.formItem, complete: Boolean(medication.form) },
    { label: t.routeItem, complete: Boolean(medication.route) },
    { label: t.indicationItem, complete: Boolean(medication.indication.trim()) },
    { label: t.prescriptionItem, complete: Boolean(medication.prescribedText.trim()) }
  ];
  const healthCompletionItems = [
    { label: t.kidneyItem, complete: kidneyContext !== 'unknown' },
    { label: t.liverItem, complete: liverContext !== 'unknown' },
    { label: t.pregnancyItem, complete: pregnancyContext !== 'unknown' },
    { label: t.breastfeedingItem, complete: breastfeedingContext !== 'unknown' }
  ];

  const makeEntry = (kind: CalculationHistoryEntry['kind'], title: string, formula: string, values: CalculationHistoryEntry['values']) => {
    onAddHistory({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, kind, title, createdAt: new Date().toISOString(), formula, values });
    setFeedback(t.saved);
  };

  const tabs: Array<{ id: Tab; label: string; icon: typeof Calculator }> = [
    { id: 'dose', label: t.dose, icon: Calculator }, { id: 'units', label: t.units, icon: Ruler },
    { id: 'iv', label: t.iv, icon: Activity }, { id: 'dilution', label: t.dilution, icon: FlaskConical },
    { id: 'review', label: t.review, icon: ClipboardList }, { id: 'history', label: t.history, icon: History }
  ];
  const activeTab = tabs.find(item => item.id === tab) ?? tabs[0];
  const visibleUnitOptions = unit.dimension === 'mass' ? massUnitOptions : volumeUnitOptions;

  const safetyBox = (message: string) => <div className="notice-box warning medical-warning"><ShieldAlert size={16}/><span><b>{t.safetyTitle}:</b> {message}</span></div>;
  const errorBox = (error: string | null) => error ? <div className="alert error medical-error"><AlertTriangle size={15}/><span>{localizedMedicalError(error, rtl)}</span></div> : null;
  const saveButton = (enabled: boolean, onClick: () => void) => <button className="secondary-button medical-save" disabled={!enabled} onClick={onClick}><Save size={15}/>{t.addHistory}</button>;

  return <section className={`content-panel glass calculator-panel medical-workspace ${rtl ? 'rtl' : ''}`} dir={rtl ? 'rtl' : 'ltr'}>
    <div className="eyebrow"><Calculator size={14}/> RXORA MEDICAL ENGINE · {MEDICAL_ENGINE_VERSION}</div>
    <h1>{t.title}</h1><p>{t.subtitle}</p>
    <details className="medical-tool-picker" ref={toolPickerRef}>
      <summary className="medical-tool-trigger">
        <span className="medical-tool-icon"><activeTab.icon size={18}/></span>
        <span className="medical-tool-copy"><small>{t.toolPicker}</small><b>{activeTab.label}</b></span>
        <ChevronDown className="medical-tool-caret" size={18}/>
      </summary>
      <div className="medical-tool-menu" role="group" aria-label={t.title}>
        {tabs.map(({ id, label, icon: Icon }) => <button type="button" key={id} className={`medical-tool-option ${tab === id ? 'selected' : ''}`} aria-pressed={tab === id} onClick={() => { setTab(id); setFeedback(''); if (toolPickerRef.current) toolPickerRef.current.open = false; }}><Icon size={17}/><span>{label}</span>{tab === id && <Check size={15}/>}</button>)}
      </div>
    </details>
    {feedback && <div className="alert success medical-feedback"><Check size={14}/>{feedback}</div>}

    {tab === 'dose' && <>
      {safetyBox(t.doseNotice)}
      <div className="medical-section-heading"><Calculator size={16}/><b>{t.dose}</b></div>
      <div className="field-grid">
        <Field rtl={rtl} theme={theme} label={t.weight} value={dose.weight} unit="kg" onChange={value => setDose(current => ({ ...current, weight: value }))}/>
        <SelectField label={t.basis} value={dose.basis} onChange={value => setDose(current => ({ ...current, basis: value as typeof dose.basis }))}>
          <option value="mg/kg/dose">{t.perDose}</option><option value="mg/kg/day">{t.perDay}</option>
        </SelectField>
        <Field rtl={rtl} theme={theme} label={t.prescribed} value={dose.amount} unit={dose.basis === 'mg/kg/dose' ? 'mg/kg/dose' : 'mg/kg/day'} onChange={value => setDose(current => ({ ...current, amount: value }))}/>
        <Field rtl={rtl} theme={theme} label={t.frequency} value={dose.frequency} unit="doses/day" step="1" onChange={value => setDose(current => ({ ...current, frequency: value }))}/>
      </div>
      <div className="calculator-divider"><span>{rtl ? 'تركيز المستحضر' : 'Product concentration'}</span></div>
      <div className="field-grid two">
        <Field rtl={rtl} theme={theme} label={t.strength} value={dose.strength} unit="mg" onChange={value => setDose(current => ({ ...current, strength: value }))}/>
        <Field rtl={rtl} theme={theme} label={t.productVolume} value={dose.productMl} unit="mL" onChange={value => setDose(current => ({ ...current, productMl: value }))}/>
        <Field rtl={rtl} theme={theme} label={t.maxSingle} value={dose.maxSingle} unit="mg" onChange={value => setDose(current => ({ ...current, maxSingle: value }))}/>
        <Field rtl={rtl} theme={theme} label={t.maxDaily} value={dose.maxDaily} unit="mg/day" onChange={value => setDose(current => ({ ...current, maxDaily: value }))}/>
      </div>
      <p className="micro-note medical-manual-limit-note">{t.manualLimitNotice}</p>
      {doseMissingInputs.length > 0 && <div className="medical-missing-fields"><b>{t.requiredMissing}</b><span>{doseMissingInputs.join(' · ')}</span></div>}
      <div className="calculator-result glass">
        <div className="result-head"><div><small>{rtl ? 'نتيجة حسابية فقط' : 'ARITHMETIC RESULT ONLY'}</small><h3>{t.calculate}</h3></div><button className="icon-button" onClick={() => setDose({ weight: '', amount: '', basis: 'mg/kg/dose', strength: '', productMl: '', frequency: '', maxSingle: '', maxDaily: '' })} aria-label="Reset"><RotateCcw size={16}/></button></div>
        {errorBox(doseEval.error)}
        {!doseEval.result ? <div className="empty-calc">{t.noResult}</div> : <>
          <div className="dose-basis-summary"><b>{rtl ? 'أساس الجرعة المستخدم' : 'Selected dose basis'}</b><span dir="ltr">{dose.basis}</span></div><div className="result-grid"><ResultTile label={t.mgDose} value={format(doseEval.result.amountMgPerDose, 4)} unit="mg"/><ResultTile label={t.mlDose} value={format(doseEval.result.volumeMlPerDose, 4)} unit="mL" featured/><ResultTile label={t.mgDay} value={format(doseEval.result.amountMgPerDay, 4)} unit="mg/day"/><ResultTile label={t.concentration} value={format(doseEval.result.concentrationMgPerMl, 4)} unit="mg/mL"/></div>
          <div className="formula-line"><b>{t.formula}</b><span>{doseEval.result.formula}</span></div>
          <div className="medical-audit-steps"><b>{rtl ? 'خطوات الحساب' : 'Calculation audit steps'}</b><ol><li>{rtl ? 'الوزن المقاس × الجرعة الموصوفة وفق أساس الجرعة المحدد.' : 'Measured weight × prescribed amount using the selected dose basis.'}</li><li>{rtl ? 'تحويل كمية الدواء إلى حجم اعتماداً على تركيز المستحضر المدخل.' : 'Convert the calculated medicine amount to volume using the entered product concentration.'}</li><li>{rtl ? 'حساب الإجمالي اليومي حسب عدد مرات الإعطاء المدخل.' : 'Calculate the daily total using the entered administrations per day.'}</li></ol><div className="medical-source-status"><Info size={15}/><span>{rtl ? 'التحقق من الجرعة والموانع والتداخلات غير منفذ؛ قاعدة البيانات السريرية غير متصلة.' : 'Dose appropriateness, contraindications and interactions were not checked; no clinical drug database is connected.'}</span></div></div>
          <div className="medical-limit-list">
            {[doseEval.result.singleDoseLimitStatus, doseEval.result.dailyLimitStatus].map((status, index) => <div key={index} className={`medical-limit ${status === 'exceeds-entered-limit' ? 'danger' : status === 'within-entered-limit' ? 'caution' : ''}`}>
              {status === 'exceeds-entered-limit' ? <AlertTriangle size={14}/> : status === 'within-entered-limit' ? <Check size={14}/> : <Clock3 size={14}/>}
              {status === 'exceeds-entered-limit' ? t.limitExceeded : status === 'within-entered-limit' ? t.limitWithin : t.limitNotChecked}
            </div>)}
          </div>
          <p className="medical-engine-meta">{t.engine}: {doseEval.result.engineVersion} · {doseEval.result.clinicalStatus}</p>
          {saveButton(true, () => makeEntry('dose', t.dose, doseEval.result!.formula, [
            { label: t.weight, value: `${dose.weight} kg` }, { label: t.basis, value: dose.basis },
            { label: t.prescribed, value: `${dose.amount} ${dose.basis}` }, { label: t.frequency, value: dose.frequency },
            { label: t.strength, value: `${dose.strength} mg` }, { label: t.productVolume, value: `${dose.productMl} mL` },
            ...(dose.maxSingle.trim() ? [{ label: t.maxSingle, value: `${dose.maxSingle} mg` }] : []),
            ...(dose.maxDaily.trim() ? [{ label: t.maxDaily, value: `${dose.maxDaily} mg/day` }] : []),
            { label: t.mgDose, value: `${format(doseEval.result!.amountMgPerDose, 6)} mg` },
            { label: t.mlDose, value: `${format(doseEval.result!.volumeMlPerDose, 6)} mL` },
            { label: t.mgDay, value: `${format(doseEval.result!.amountMgPerDay, 6)} mg/day` },
            { label: t.engine, value: doseEval.result!.engineVersion }
          ]))}
        </>}
      </div>
      <div className="context-card glass medical-context-card">
        <button className="accordion-head" aria-expanded={contextOpen} onClick={() => setContextOpen(current => !current)}><span><Activity size={17}/>{t.contextTitle}</span><span>{contextOpen ? '−' : '+'}</span></button>
        {contextOpen && <div className="context-body">
          <SelectField label={t.ageGroup} value={patientAgeGroup} onChange={setPatientAgeGroup}><option value="">{t.unknown}</option>{(['newborn','infant','child','adolescent','adult','elderly'] as const).map(value => <option key={value} value={value}>{t[value]}</option>)}</SelectField>
          <div className="age-field" style={{ marginTop: 10 }}><Field rtl={rtl} theme={theme} label={t.age} value={patientAge} unit={patientAgeUnit === 'years' ? t.years : patientAgeUnit === 'months' ? t.months : t.days} step="1" onChange={setPatientAge}/><SelectField label={rtl ? 'وحدة العمر' : 'Age unit'} value={patientAgeUnit} onChange={value => setPatientAgeUnit(value as 'years'|'months'|'days')}><option value="years">{t.years}</option><option value="months">{t.months}</option><option value="days">{t.days}</option></SelectField></div>
          <div className="context-checks">{Object.entries(patientContext).map(([key, value]) => <label key={key} className="context-check"><input type="checkbox" checked={value} onChange={event => setPatientContext(current => ({ ...current, [key]: event.target.checked }))}/><span>{t[key as keyof typeof t]}</span></label>)}</div>
          <p className="micro-note">{t.contextHint}</p>
        </div>}
        <button type="button" className="medical-review-link" onClick={() => setTab('review')}><ClipboardList size={15}/>{t.openReview}<ChevronRight size={15}/></button>
      </div>
    </>}

    {tab === 'units' && <>
      <div className="medical-section-heading"><Ruler size={16}/><b>{t.units}</b></div>
      <div className="field-grid">
        <SelectField label={t.unitDimension} value={unit.dimension} onChange={value => {
          const dimension = value as 'mass' | 'volume';
          setUnit(current => ({ ...current, dimension, from: dimension === 'mass' ? 'mg' : 'mL', to: dimension === 'mass' ? 'mcg' : 'uL' }));
        }}><option value="mass">{t.massUnits}</option><option value="volume">{t.volumeUnits}</option></SelectField>
        <Field rtl={rtl} theme={theme} label={t.value} value={unit.value} onChange={value => setUnit(current => ({ ...current, value }))}/>
        <SelectField label={t.from} value={unit.from} onChange={value => setUnit(current => ({ ...current, from: value as MedicalUnit }))}>{visibleUnitOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</SelectField>
        <SelectField label={t.to} value={unit.to} onChange={value => setUnit(current => ({ ...current, to: value as MedicalUnit }))}>{visibleUnitOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</SelectField>
      </div>
      {errorBox(unitEval.error)}
      {unitEval.result && <div className="calculator-result glass"><div className="result-grid"><ResultTile label={t.converted} value={format(unitEval.result.value, 8)} unit={unitEval.result.to} featured/></div><div className="formula-line"><b>{t.formula}</b><span>{unit.value} {unit.from} → {format(unitEval.result.value, 8)} {unit.to}</span></div>{saveButton(true, () => makeEntry('unit', t.units, 'value × source factor ÷ target factor', [{ label: t.value, value: `${unit.value} ${unit.from}` }, { label: t.converted, value: `${format(unitEval.result!.value, 8)} ${unit.to}` }]))}</div>}
      <p className="micro-note unit-conversion-hint">{t.unitConversionHint} {rtl ? 'ولا يحوّل النظام القطرات أو الملاعق إلى أحجام ثابتة.' : 'Drops and household spoons are not treated as fixed volumes.'}</p>
    </>}

    {tab === 'iv' && <>
      {safetyBox(t.ivSafety)}
      <div className="medical-section-heading"><Gauge size={16}/><b>{t.fluidTitle}</b></div>
      <div className="field-grid">
        <Field rtl={rtl} theme={theme} label={t.volume} value={fluid.volume} unit="mL" onChange={value => setFluid(current => ({ ...current, volume: value }))}/>
        <Field rtl={rtl} theme={theme} label={t.duration} value={fluid.duration} onChange={value => setFluid(current => ({ ...current, duration: value }))}/>
        <SelectField label={rtl ? 'وحدة الوقت' : 'Time unit'} value={fluid.durationUnit} onChange={value => setFluid(current => ({ ...current, durationUnit: value as typeof fluid.durationUnit }))}><option value="hours">{t.hours}</option><option value="minutes">{t.minutes}</option></SelectField>
        <Field rtl={rtl} theme={theme} label={t.dropFactor} value={fluid.dropFactor} unit="gtt/mL" onChange={value => setFluid(current => ({ ...current, dropFactor: value }))}/>
      </div>
      {errorBox(fluidEval.error)}
      {fluidEval.result && <div className="calculator-result glass"><div className="result-grid"><ResultTile label={t.rate} value={format(fluidEval.result.rateMlPerHour, 4)} unit="mL/hour" featured/>{fluidEval.result.dropsPerMinute !== null && <ResultTile label={fluidEval.result.dropRateStatus === 'whole-drop-count' ? t.drops : t.dropsMath} value={format(fluidEval.result.dropsPerMinute, 6)} unit="gtt/min"/>}</div>{fluidEval.result.dropRateStatus === 'below-one-drop-per-minute' && <div className="notice-box danger medical-warning"><AlertTriangle size={16}/><span>{t.dropBelowOne}</span></div>}{fluidEval.result.dropRateStatus === 'fractional-drop-count' && <div className="notice-box warning medical-warning"><AlertTriangle size={16}/><span>{t.dropFractional}</span></div>}<div className="formula-line"><b>{t.formula}</b><span>{fluidEval.result.formula}</span></div>{saveButton(true, () => makeEntry('infusion', t.fluidTitle, fluidEval.result!.formula, [{ label: t.volume, value: `${fluid.volume} mL` }, { label: t.duration, value: `${fluid.duration} ${fluid.durationUnit}` }, { label: t.rate, value: `${format(fluidEval.result!.rateMlPerHour, 6)} mL/hour` }, ...(fluidEval.result!.dropsPerMinute === null ? [] : [{ label: t.drops, value: `${format(fluidEval.result!.dropsPerMinute, 8)} gtt/min (${fluidEval.result!.dropRateStatus})` }])]))}</div>}

      <div className="calculator-divider"><span>{t.medTitle}</span></div>
      <div className="field-grid">
        <Field rtl={rtl} theme={theme} label={t.medicineAmount} value={medInfusion.amount} unit="mg" onChange={value => setMedInfusion(current => ({ ...current, amount: value }))}/>
        <Field rtl={rtl} theme={theme} label={t.finalVolume} value={medInfusion.volume} unit="mL" onChange={value => setMedInfusion(current => ({ ...current, volume: value }))}/>
        <Field rtl={rtl} theme={theme} label={t.prescribedRate} value={medInfusion.rate} unit="mg/hour" onChange={value => setMedInfusion(current => ({ ...current, rate: value }))}/>
      </div>
      {errorBox(medicationInfusionEval.error)}
      {medicationInfusionEval.result && <div className="calculator-result glass"><div className="result-grid"><ResultTile label={t.concentration} value={format(medicationInfusionEval.result.concentrationMgPerMl, 5)} unit="mg/mL"/><ResultTile label={t.rate} value={format(medicationInfusionEval.result.pumpRateMlPerHour, 5)} unit="mL/hour" featured/></div><div className="formula-line"><b>{t.formula}</b><span>{medicationInfusionEval.result.formula}</span></div>{saveButton(true, () => makeEntry('medication-infusion', t.medTitle, medicationInfusionEval.result!.formula, [{ label: t.medicineAmount, value: `${medInfusion.amount} mg` }, { label: t.finalVolume, value: `${medInfusion.volume} mL` }, { label: t.prescribedRate, value: `${medInfusion.rate} mg/hour` }, { label: t.rate, value: `${format(medicationInfusionEval.result!.pumpRateMlPerHour, 6)} mL/hour` }]))}</div>}
    </>}

    {tab === 'dilution' && <>
      {safetyBox(t.dilutionSafety)}
      <div className="medical-section-heading"><Syringe size={16}/><b>{t.dilution}</b></div>
      <div className="field-grid">
        <Field rtl={rtl} theme={theme} label={t.stock} value={dilution.stock} unit="mg/mL" onChange={value => setDilution(current => ({ ...current, stock: value }))}/>
        <Field rtl={rtl} theme={theme} label={t.target} value={dilution.target} unit="mg/mL" onChange={value => setDilution(current => ({ ...current, target: value }))}/>
        <Field rtl={rtl} theme={theme} label={t.final} value={dilution.finalVolume} unit="mL" onChange={value => setDilution(current => ({ ...current, finalVolume: value }))}/>
      </div>
      {errorBox(dilutionEval.error)}
      {dilutionEval.result && <div className="calculator-result glass"><div className="result-grid"><ResultTile label={t.stockVolume} value={format(dilutionEval.result.stockVolumeMl, 5)} unit="mL" featured/><ResultTile label={t.diluentVolume} value={format(dilutionEval.result.diluentVolumeMl, 5)} unit="mL"/><ResultTile label={t.final} value={format(dilutionEval.result.finalVolumeMl, 5)} unit="mL"/></div><div className="formula-line"><b>{t.formula}</b><span>{dilutionEval.result.formula}</span></div>{saveButton(true, () => makeEntry('dilution', t.dilution, dilutionEval.result!.formula, [{ label: t.stock, value: `${dilution.stock} mg/mL` }, { label: t.target, value: `${dilution.target} mg/mL` }, { label: t.final, value: `${dilution.finalVolume} mL` }, { label: t.stockVolume, value: `${format(dilutionEval.result!.stockVolumeMl, 6)} mL` }, { label: t.diluentVolume, value: `${format(dilutionEval.result!.diluentVolumeMl, 6)} mL` }]))}</div>}
    </>}

    {tab === 'review' && <>
      <div className="medical-review-overview">
        <div className="medical-review-overview-head"><ClipboardList size={17}/><b>{t.reviewStatus}</b></div>
        <div className="medical-review-overview-grid">
          <div><small>{t.patientSection}</small><strong>{patientCompletionItems.filter(item => item.complete).length}/{patientCompletionItems.length}</strong></div>
          <div><small>{t.medicationSection}</small><strong>{medicationCompletionItems.filter(item => item.complete).length}/{medicationCompletionItems.length}</strong></div>
          <div><small>{t.healthSection}</small><strong>{healthCompletionItems.filter(item => item.complete).length}/{healthCompletionItems.length}</strong></div>
        </div>
        <div className="medical-review-source-flag"><ShieldAlert size={16}/><span><b>{rtl ? 'التحقق السريري غير متاح' : 'Clinical checks unavailable'}</b><small>{t.sourceUnavailable}</small></span></div>
      </div>
      <p className="micro-note medical-local-note">{t.localOnly}</p>

      <details className="medical-disclosure" open={openReviewSection === 'patient'}>
        <summary onClick={event => { event.preventDefault(); setOpenReviewSection(current => current === 'patient' ? null : 'patient'); }}>
          <span className="medical-disclosure-title"><UserRound size={17}/><b>{t.patientInfo}</b></span>
          <span className="medical-disclosure-meta">{patientCompletionItems.filter(item => item.complete).length}/{patientCompletionItems.length}<ChevronRight size={17}/></span>
        </summary>
        <div className="medical-disclosure-body">
          <div className="field-grid">
            <TextField label={t.patientAlias} value={patientAlias} onChange={setPatientAlias} placeholder={rtl ? 'مثال: مريض 01' : 'e.g. Patient 01'}/>
            <Field rtl={rtl} theme={theme} label={t.age} value={patientAge} unit={patientAgeUnit === 'years' ? t.years : patientAgeUnit === 'months' ? t.months : t.days} step="1" onChange={setPatientAge}/>
            <SelectField label={rtl ? 'وحدة العمر' : 'Age unit'} value={patientAgeUnit} onChange={value => setPatientAgeUnit(value as 'years'|'months'|'days')}><option value="years">{t.years}</option><option value="months">{t.months}</option><option value="days">{t.days}</option></SelectField>
            <SelectField label={t.ageGroup} value={patientAgeGroup} onChange={setPatientAgeGroup}><option value="">{t.unknown}</option>{(['newborn','infant','child','adolescent','adult','elderly'] as const).map(value => <option key={value} value={value}>{t[value]}</option>)}</SelectField>
            <Field rtl={rtl} theme={theme} label={t.height} value={patientHeight} unit="cm" onChange={setPatientHeight}/>
            <SelectField label={t.sex} value={patientSex} onChange={setPatientSex}><option value="">{t.unspecified}</option><option value="female">{t.female}</option><option value="male">{t.male}</option></SelectField>
            <Field rtl={rtl} theme={theme} label={t.weight} value={dose.weight} unit="kg" onChange={value => setDose(current => ({ ...current, weight: value }))}/>
          </div>
          <div className="field-grid medical-review-single-field"><SelectField label={t.allergyStatus} value={allergyStatus} onChange={setAllergyStatus}><option value="unknown">{t.unknown}</option><option value="noKnown">{t.noKnown}</option><option value="reportedIssue">{t.reportedIssue}</option></SelectField></div>
          <label className="field-label medical-textarea-field"><span>{t.allergies}</span><textarea rows={2} value={allergyDetails} onChange={event => setAllergyDetails(event.target.value)} placeholder={rtl ? 'اكتب المادة أو التفاعل المعروف، أو اتركه فارغاً إذا لم تتوفر المعلومة' : 'Record the substance or reaction, or leave blank if unknown'}/></label>
          <label className="field-label medical-textarea-field"><span>{t.currentMeds}</span><textarea rows={3} value={currentMedications} onChange={event => setCurrentMedications(event.target.value)} placeholder={rtl ? 'دوّن الأدوية الحالية كما أُبلغت بها' : 'List current medicines as reported'}/></label>
          <label className="field-label medical-textarea-field"><span>{t.comorbidities}</span><textarea rows={2} value={comorbidityNotes} onChange={event => setComorbidityNotes(event.target.value)} placeholder={rtl ? 'الحالات المصاحبة أو الملاحظات المهمة' : 'Relevant conditions or notes'}/></label>
        </div>
      </details>

      <details className="medical-disclosure" open={openReviewSection === 'health'}>
        <summary onClick={event => { event.preventDefault(); setOpenReviewSection(current => current === 'health' ? null : 'health'); }}>
          <span className="medical-disclosure-title"><Activity size={17}/><b>{t.healthSection}</b></span>
          <span className="medical-disclosure-meta">{healthCompletionItems.filter(item => item.complete).length}/{healthCompletionItems.length}<ChevronRight size={17}/></span>
        </summary>
        <div className="medical-disclosure-body">
          <p className="micro-note">{t.contextHint}</p>
          <div className="field-grid">
            <SelectField label={t.kidneyStatus} value={kidneyContext} onChange={setKidneyContext}><option value="unknown">{t.unknown}</option><option value="noKnown">{t.noKnown}</option><option value="reportedIssue">{t.reportedIssue}</option></SelectField>
            <SelectField label={t.liverStatus} value={liverContext} onChange={setLiverContext}><option value="unknown">{t.unknown}</option><option value="noKnown">{t.noKnown}</option><option value="reportedIssue">{t.reportedIssue}</option></SelectField>
            <SelectField label={t.pregnancyStatus} value={pregnancyContext} onChange={setPregnancyContext}><option value="unknown">{t.unknown}</option><option value="yes">{t.pregnantYes}</option><option value="no">{t.pregnantNo}</option><option value="notApplicable">{t.notApplicable}</option></SelectField>
            <SelectField label={t.breastfeedingStatus} value={breastfeedingContext} onChange={setBreastfeedingContext}><option value="unknown">{t.unknown}</option><option value="yes">{t.breastfeedingYes}</option><option value="no">{t.breastfeedingNo}</option><option value="notApplicable">{t.notApplicable}</option></SelectField>
          </div>
        </div>
      </details>

      <details className="medical-disclosure" open={openReviewSection === 'medication'}>
        <summary onClick={event => { event.preventDefault(); setOpenReviewSection(current => current === 'medication' ? null : 'medication'); }}>
          <span className="medical-disclosure-title"><Pill size={17}/><b>{t.medicationInfo}</b></span>
          <span className="medical-disclosure-meta">{medicationCompletionItems.filter(item => item.complete).length}/{medicationCompletionItems.length}<ChevronRight size={17}/></span>
        </summary>
        <div className="medical-disclosure-body">
          <div className="field-grid">
            <TextField label={t.medicationName} value={medication.name} onChange={value => setMedication(current => ({ ...current, name: value }))}/>
            <TextField label={t.ingredient} value={medication.ingredient} onChange={value => setMedication(current => ({ ...current, ingredient: value }))}/>
            <TextField label={rtl ? 'التركيز المكتوب' : 'Labeled strength'} value={medication.strength} onChange={value => setMedication(current => ({ ...current, strength: value }))}/>
            <SelectField label={t.productForm} value={medication.form} onChange={value => setMedication(current => ({ ...current, form: value }))}><option value="">{t.unknown}</option><option value="tablet">{t.tablet}</option><option value="capsule">{t.capsule}</option><option value="liquid">{t.liquid}</option><option value="injection">{t.injection}</option><option value="other">{t.otherForm}</option></SelectField>
            <SelectField label={t.route} value={medication.route} onChange={value => setMedication(current => ({ ...current, route: value }))}><option value="">{t.unknown}</option><option value="oral">{t.oral}</option><option value="iv">{t.ivRoute}</option><option value="im">{t.imRoute}</option><option value="topical">{t.topical}</option><option value="other">{t.otherRoute}</option></SelectField>
          </div>
          <label className="field-label medical-textarea-field"><span>{t.indication}</span><textarea rows={2} value={medication.indication} onChange={event => setMedication(current => ({ ...current, indication: event.target.value }))}/></label>
          <label className="field-label medical-textarea-field"><span>{t.prescribedText}</span><textarea rows={3} value={medication.prescribedText} onChange={event => setMedication(current => ({ ...current, prescribedText: event.target.value }))}/></label>
          <button type="button" className="secondary-button medical-save" onClick={() => setFeedback(t.patientSaved)}><Save size={15}/>{rtl ? 'حفظ مؤقت للمراجعة' : 'Save review for this session'}</button>
        </div>
      </details>

      <details className="medical-disclosure medical-trust-disclosure" open={openReviewSection === 'trust'}>
        <summary onClick={event => { event.preventDefault(); setOpenReviewSection(current => current === 'trust' ? null : 'trust'); }}>
          <span className="medical-disclosure-title"><ShieldAlert size={17}/><b>{rtl ? 'طبقة الثقة الطبية' : 'RxORA Trust Layer'}</b></span>
          <span className="medical-trust-state">{rtl ? 'غير متصلة' : 'Not connected'}</span>
          <ChevronRight className="medical-disclosure-chevron" size={17}/>
        </summary>
        <div className="medical-disclosure-body">
          <div className="medical-review-metrics">
            <div><span>{rtl ? 'حالة قاعدة الأدوية' : 'Drug database status'}</span><strong className="pending-text">{rtl ? 'غير متصلة' : 'Not connected'}</strong></div>
            <div><span>{rtl ? 'اكتمال التغطية' : 'Coverage'}</span><strong>{rtl ? 'غير متاح' : 'Unavailable'}</strong></div>
          </div>
          <div className="medical-limit-list medical-trust-list">
            {trustSnapshot.domains.map(domain => <div className="medical-limit" key={domain.id}><AlertTriangle size={13}/><span>{rtl ? domain.labelAr : domain.labelEn}: {rtl ? 'غير متاح — لم يتم التحقق' : 'Unavailable — not checked'}</span></div>)}
          </div>
          <p className="micro-note">{rtl ? 'لا توجد حالياً قاعدة دوائية موثوقة مرتبطة بهذا الإصدار. لذلك لا يمكن إصدار نتيجة سلبية للتداخلات أو تأكيد السلامة. تاريخ المراجعة وإصدار المصدر: غير متاح.' : 'No trusted drug reference is connected to this release. A negative interaction result or safety clearance cannot be issued. Source review date and version: unavailable.'}</p>
        </div>
      </details>

      <details className="medical-disclosure medical-completeness-disclosure" open={openReviewSection === 'completeness'}>
        <summary onClick={event => { event.preventDefault(); setOpenReviewSection(current => current === 'completeness' ? null : 'completeness'); }}>
          <span className="medical-disclosure-title"><ClipboardList size={17}/><b>{t.reviewCoverage}</b></span>
          <span className="medical-disclosure-meta">{patientCompletionItems.filter(item => item.complete).length + medicationCompletionItems.filter(item => item.complete).length + healthCompletionItems.filter(item => item.complete).length}/{patientCompletionItems.length + medicationCompletionItems.length + healthCompletionItems.length}<ChevronRight size={17}/></span>
        </summary>
        <div className="medical-disclosure-body">
          <div className="medical-completion-grid">
            {[{ title: t.patientSection, items: patientCompletionItems }, { title: t.medicationSection, items: medicationCompletionItems }, { title: t.healthSection, items: healthCompletionItems }].map(section => {
              const complete = section.items.filter(item => item.complete).length;
              return <div className="medical-completion-section" key={section.title}>
                <div className="medical-completion-heading"><b>{section.title}</b><strong>{complete}/{section.items.length}</strong></div><small className="medical-completion-caption">{complete} {t.completeLabel} · {section.items.length - complete} {t.missingLabel}</small>
                <div className="medical-completion-track"><span style={{ width: `${complete / section.items.length * 100}%` }}/></div>
                <ul>{section.items.map(item => <li className={item.complete ? 'is-complete' : 'is-missing'} key={item.label}><span>{item.complete ? '✓' : '•'}</span>{item.label}</li>)}</ul>
              </div>;
            })}
          </div>
          <p className="micro-note">{t.completenessDisclaimer} {t.notClinicalReview}</p>
        </div>
      </details>
    </>}
    {tab === 'history' && <>
      <div className="medical-section-heading"><History size={16}/><b>{t.historyTitle}</b></div>
      <p className="micro-note">{t.sessionOnly}</p>
      {history.length === 0 ? <div className="empty-calc"><FileText size={25}/><span>{t.emptyHistory}</span></div> : <div className="medical-history-list">{history.map(entry => <article className="medical-history-item glass" key={entry.id}>
        <div className="medical-history-head"><div><small>{entry.kind.toUpperCase()}</small><b>{entry.title}</b></div><time>{new Date(entry.createdAt).toLocaleString(rtl ? 'ar' : 'en')}</time></div>
        <div className="medical-history-values">{entry.values.map((value, index) => <div key={`${entry.id}-${index}`}><span>{value.label}</span><b>{value.value}</b></div>)}</div>
        <small className="medical-history-formula">{entry.formula}</small>
      </article>)}</div>}
      {history.length > 0 && <div className="medical-history-actions"><button className="secondary-button" onClick={() => { if (window.confirm(t.exportWarning)) downloadCsv(history); }}><Download size={15}/>{t.export}</button><button className="text-button danger-text" onClick={() => { if (window.confirm(t.clearWarning)) onClearHistory(); }}><RotateCcw size={14}/>{t.clear}</button></div>}
    </>}

    <div className="medical-footer-note"><ShieldAlert size={15}/><span>{rtl ? 'لا تعتمد على هذه النتائج لاتخاذ قرار علاجي مستقل. يجب مراجعة الأمر الطبي والمصدر والبروتوكول المعتمد من مختص.' : 'Do not use these results as an independent treatment decision. Verify the clinical order, reference and approved protocol with a qualified professional.'}</span></div>
  </section>;
}
