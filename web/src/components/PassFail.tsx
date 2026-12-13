export default function PassFail({
  value,
  onChange,
}: {
  value: boolean;
  onChange: (passed: boolean) => void;
}) {
  return (
    <div className="segmented" role="group" aria-label="Result">
      <button
        type="button"
        className={value ? 'is-on-pass' : ''}
        onClick={() => onChange(true)}
      >
        Pass
      </button>
      <button
        type="button"
        className={!value ? 'is-on-fail' : ''}
        onClick={() => onChange(false)}
      >
        Fail
      </button>
    </div>
  );
}
