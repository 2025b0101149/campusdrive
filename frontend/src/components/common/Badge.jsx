const TYPE_STYLES = {
  PDF: 'bg-rose-50 text-rose-700 border-rose-200',
  PNG: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  JPG: 'bg-amber-50 text-amber-700 border-amber-200',
  DOCX: 'bg-blue-50 text-blue-700 border-blue-200',
  owner: 'bg-blue-50 text-blue-700 border-blue-200',
  member: 'bg-slate-100 text-slate-700 border-slate-200',
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  expired: 'bg-amber-50 text-amber-700 border-amber-200',
  revoked: 'bg-rose-50 text-rose-700 border-rose-200',
};

export default function Badge({ children, variant = 'member', className = '' }) {
  const style = TYPE_STYLES[variant] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${style} ${className}`}
    >
      {children}
    </span>
  );
}
