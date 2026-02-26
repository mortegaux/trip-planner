import { useState, useEffect } from 'react';
import './UpdatePrompt.css';

const UpdatePrompt: React.FC = () => {
  const [showUpdate, setShowUpdate] = useState(false);

  useEffect(() => {
    const handler = () => setShowUpdate(true);
    window.addEventListener('sw-update-available', handler);
    return () => window.removeEventListener('sw-update-available', handler);
  }, []);

  const handleUpdate = () => {
    window.location.reload();
  };

  const handleDismiss = () => {
    setShowUpdate(false);
  };

  if (!showUpdate) return null;

  return (
    <div className="update-prompt">
      <span>A new version is available</span>
      <div className="update-prompt-actions">
        <button className="update-btn" onClick={handleUpdate}>Update</button>
        <button className="update-dismiss-btn" onClick={handleDismiss}>Later</button>
      </div>
    </div>
  );
};

export default UpdatePrompt;
