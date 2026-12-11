function Toasts({ toasts }) {
  return (
    <div className="toasts" role="status" aria-live="polite" aria-relevant="additions">
      {toasts.map(t => (
        <div key={t.id} className="toast">{t.text}</div>
      ))}
    </div>
  );
}

export default Toasts;
