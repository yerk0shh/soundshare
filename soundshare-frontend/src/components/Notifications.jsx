import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { removeNotification } from "../app/store";

export default function Notifications() {
  const dispatch = useDispatch();
  const items = useSelector((state) => state.notifications);

  useEffect(() => {
    if (items.length === 0) return;
    const timer = setTimeout(() => {
      dispatch(removeNotification(items[0].id));
    }, 3000);
    return () => clearTimeout(timer);
  }, [items]);

  return (
    <div className="notifications">
      {items.map((item) => (
        <button
          key={item.id}
          className={`toast ${item.type}`}
          onClick={() => dispatch(removeNotification(item.id))}
        >
          {item.text}
        </button>
      ))}
    </div>
  );
}