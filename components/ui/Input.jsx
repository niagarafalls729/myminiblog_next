import { useState } from 'react';
import styles from './Input.module.css';

export default function Input({
  label,
  type = 'text',
  error,
  helperText,
  fullWidth = false,
  required = false,
  disabled = false,
  placeholder,
  value,
  onChange,
  onFocus,
  onBlur,
  className = '',
  ...props
}) {
  const [isFocused, setIsFocused] = useState(false);

  const inputClasses = [
    styles.input,
    fullWidth && styles.fullWidth,
    error && styles.error,
    disabled && styles.disabled,
    isFocused && styles.focused,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const handleFocus = e => {
    setIsFocused(true);
    onFocus?.(e);
  };

  const handleBlur = e => {
    setIsFocused(false);
    onBlur?.(e);
  };

  return (
    <div className={styles.inputGroup}>
      {label && (
        <label className={styles.label}>
          {label}
          {required && <span className={styles.required}>*</span>}
        </label>
      )}
      <input
        type={type}
        className={inputClasses}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        disabled={disabled}
        required={required}
        {...props}
      />
      {/* 안내 문구: error 는 빨간색으로 보여 줄지(true/false)만 정하고, 글자는 helperText 를 쓴다
          (예전 {error || helperText} 는 error 가 true 이면 화면에 아무것도 나오지 않았다) */}
      {helperText && (
        <div
          className={`${styles.helperText} ${error ? styles.errorText : ''}`}
        >
          {helperText}
        </div>
      )}
    </div>
  );
}
