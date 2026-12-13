import './BottomNav.css';

interface BottomNavProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
}

const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onTabChange }) => {
  return (
    <nav className="bottom-nav" aria-label="Section navigation">
      <button
        className={`bottom-nav-item ${activeTab === 'today' ? 'active' : ''}`}
        onClick={() => onTabChange('today')}
        aria-current={activeTab === 'today' ? 'true' : undefined}
        aria-label="Today"
      >
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="10" cy="10" r="4" />
          <line x1="10" y1="1.5" x2="10" y2="3.5" />
          <line x1="10" y1="16.5" x2="10" y2="18.5" />
          <line x1="1.5" y1="10" x2="3.5" y2="10" />
          <line x1="16.5" y1="10" x2="18.5" y2="10" />
          <line x1="4" y1="4" x2="5.4" y2="5.4" />
          <line x1="14.6" y1="14.6" x2="16" y2="16" />
          <line x1="4" y1="16" x2="5.4" y2="14.6" />
          <line x1="14.6" y1="5.4" x2="16" y2="4" />
        </svg>
        <span>Today</span>
      </button>
      <button
        className={`bottom-nav-item ${activeTab === 'itinerary' ? 'active' : ''}`}
        onClick={() => onTabChange('itinerary')}
        aria-current={activeTab === 'itinerary' ? 'true' : undefined}
        aria-label="Itinerary"
      >
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2">
          <line x1="3" y1="5" x2="17" y2="5" />
          <line x1="3" y1="10" x2="17" y2="10" />
          <line x1="3" y1="15" x2="12" y2="15" />
        </svg>
        <span>Itinerary</span>
      </button>
      <button
        className={`bottom-nav-item ${activeTab === 'map' ? 'active' : ''}`}
        onClick={() => onTabChange('map')}
        aria-current={activeTab === 'map' ? 'true' : undefined}
        aria-label="Map"
      >
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M10 2C6.5 2 4 5 4 8c0 4.5 6 10 6 10s6-5.5 6-10c0-3-2.5-6-6-6z" />
          <circle cx="10" cy="8" r="2" />
        </svg>
        <span>Map</span>
      </button>
      <button
        className={`bottom-nav-item ${activeTab === 'budget' ? 'active' : ''}`}
        onClick={() => onTabChange('budget')}
        aria-current={activeTab === 'budget' ? 'true' : undefined}
        aria-label="Budget"
      >
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="2" y="5" width="16" height="12" rx="2" />
          <path d="M2 9h16" />
        </svg>
        <span>Budget</span>
      </button>
      <button
        className={`bottom-nav-item ${activeTab === 'documents' ? 'active' : ''}`}
        onClick={() => onTabChange('documents')}
        aria-current={activeTab === 'documents' ? 'true' : undefined}
        aria-label="Documents"
      >
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M4 2h8l4 4v12H4V2z" />
          <polyline points="12,2 12,6 16,6" />
        </svg>
        <span>Docs</span>
      </button>
    </nav>
  );
};

export default BottomNav;
