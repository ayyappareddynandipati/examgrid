import { cloneElement, createContext, useContext, useState } from 'react';

const FormErrors = createContext({});

const errorFor = (input) => {
  const { validity, required, value, type, minLength, min } = input;
  if (required && !value.trim()) {
    return type === 'date' ? 'Choose a date' : input.tagName === 'SELECT' ? 'Choose an option' : 'This field is required';
  }
  if (minLength > 0 && value && value.length < minLength) return `Use at least ${minLength} characters`;
  if (validity.rangeUnderflow) return `Must be ${min} or more`;
  if (validity.typeMismatch) return type === 'email' ? 'Enter a valid email address' : 'This value is not valid';
  return validity.valid ? null : input.validationMessage;
};

/** A form that shows what is wrong under each field instead of the browser's pop-up. */
export const Form = ({ onSubmit, children, ...props }) => {
  const [errors, setErrors] = useState({});

  const submit = (e) => {
    e.preventDefault();
    const wrong = [...e.currentTarget.elements]
      .filter((input) => input.name && input.willValidate)
      .map((input) => [input, errorFor(input)])
      .filter(([, error]) => error);
    setErrors(Object.fromEntries(wrong.map(([input, error]) => [input.name, error])));
    if (wrong.length) wrong[0][0].focus();
    else onSubmit(e);
  };
  const clear = ({ target }) => setErrors((old) => (old[target.name] ? { ...old, [target.name]: null } : old));

  return (
    <form noValidate onSubmit={submit} onChange={clear} {...props}>
      <FormErrors.Provider value={errors}>{children}</FormErrors.Provider>
    </form>
  );
};

/**
 * Label, input and error of one field. "wrap" puts something around the input
 * (an icon or a show/hide button); without a label, give the input an aria-label.
 */
export const Field = ({
  name, label, required = false, wrap = (input) => input, children,
  labelClass = 'block text-sm font-medium text-gray-700 mb-2',
}) => {
  const error = useContext(FormErrors)[name];
  const id = `field-${name}`;
  const input = cloneElement(children, {
    id, name, required, 'aria-invalid': !!error, 'aria-describedby': error ? `${id}-error` : undefined,
  });
  return (
    <div>
      {label && (
        <label htmlFor={id} className={labelClass}>
          {label}{required && <span className="text-red-700" aria-hidden="true"> *</span>}
        </label>
      )}
      {wrap(input)}
      {error && <p id={`${id}-error`} className="mt-1 text-left text-xs text-red-700">{error}</p>}
    </div>
  );
};
