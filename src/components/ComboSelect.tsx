import { useEffect, useState } from 'react';
import { addFieldOption, getFieldOptions } from '../lib/db';
import { Input } from './ui/input';

interface Props {
  field: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export default function ComboSelect({ field, label, value, onChange, placeholder }: Props) {
  const [options, setOptions] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    void getFieldOptions(field).then((items) => {
      if (!cancelled) setOptions(items);
    });
    return () => {
      cancelled = true;
    };
  }, [field]);

  async function handleBlur() {
    const trimmed = value.trim();
    if (!trimmed || options.includes(trimmed)) return;
    await addFieldOption(field, trimmed);
    setOptions(await getFieldOptions(field));
  }

  return (
    <label className="form-field">
      <span className="form-label">{label}</span>
      <Input
        className="h-10"
        list={`options-${field}`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={() => void handleBlur()}
        placeholder={placeholder}
      />
      <datalist id={`options-${field}`}>
        {options.map((option) => <option key={option} value={option} />)}
      </datalist>
    </label>
  );
}
