export default function ConfirmModal({ title, onCancel, onConfirm }) {
  return (
    <div className="modalShade">
      <div className="modal">
        <h3>{title}</h3>
        <div className="row">
          <button onClick={onCancel}>Cancel</button>
          <button className="danger" onClick={onConfirm}>Delete</button>
        </div>
      </div>
    </div>
  );
}
