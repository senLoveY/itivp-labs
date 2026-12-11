import { useId } from 'react';

export default function SettingsChoice({ label, value, options, onChange, disabled }) {
  const name = useId();

  return (
    <div className="settings-row">
      <span className="settings-label" id={name + '-label'}>{label}</span>
      <div className="settings-choice" role="group" aria-labelledby={name + '-label'}>
        {options.map(option => (
          <label key={option.value}>
            <input className="visually-hidden settings-choice-input" type="radio" name={name}
              value={option.value} checked={value === option.value}
              onChange={() => onChange(option.value)} disabled={disabled} />
            <span className="settings-choice-label" lang={option.lang}>
              {option.icon}
              {option.label}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
