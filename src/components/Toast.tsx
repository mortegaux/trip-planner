import './Toast.css';

interface ToastProps {
  message: string;
  visible: boolean;
}

const Toast = ({ message, visible }: ToastProps) => {
  return (
    <div className={`toast${visible ? ' toast--visible' : ''}`} role="status" aria-live="polite" aria-atomic="true">
      {message}
    </div>
  );
};

export default Toast;
