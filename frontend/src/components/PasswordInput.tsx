import React, { useState } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';

interface PasswordInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** Tailwind focus ring color class, e.g. "focus:ring-blue-500" */
  ringClass?: string;
  autoComplete?: string;
  required?: boolean;
}

/** Password field with a show/hide (eye) toggle. */
export const PasswordInput: React.FC<PasswordInputProps> = ({
  value,
  onChange,
  placeholder = 'Enter password',
  ringClass = 'focus:ring-blue-500',
  autoComplete = 'current-password',
  required = true,
}) => {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
      <input
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        autoComplete={autoComplete}
        placeholder={placeholder}
        className={`w-full pl-10 pr-11 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white text-sm focus:ring-2 ${ringClass} focus:outline-none`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute right-3 top-2.5 p-0.5 text-slate-500 hover:text-slate-300"
        aria-label={visible ? 'Hide password' : 'Show password'}
        title={visible ? 'Hide password' : 'Show password'}
      >
        {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
};
