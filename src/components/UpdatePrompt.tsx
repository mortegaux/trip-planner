import { useServiceWorker } from '../hooks/useServiceWorker';
import './UpdatePrompt.css';

const UpdatePrompt: React.FC = () => {
  const { needRefresh, updateApp, dismissUpdate } = useServiceWorker();

  if (!needRefresh) return null;

  return (
    <div className="update-prompt" role="status" aria-live="polite">
      <span>A new version is available</span>
      <div className="update-prompt-actions">
        <button type="button" className="update-btn" onClick={() => void updateApp()}>Update</button>
        <button type="button" className="update-dismiss-btn" onClick={dismissUpdate}>Later</button>
      </div>
    </div>
  );
};

export default UpdatePrompt;