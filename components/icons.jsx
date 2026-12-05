const UI_ICON_SHAPES = {
  flag: <><path d="M5 3v18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /><path d="M6 4h11l-2.5 4L17 12H6z" fill="currentColor" /></>,
  people: <><circle cx="8" cy="7" r="3.2" fill="currentColor" /><circle cx="16.5" cy="8" r="2.7" fill="currentColor" opacity="0.75" /><path d="M2.5 20c0-4 2.4-7 5.5-7s5.5 3 5.5 7z" fill="currentColor" /><path d="M12.5 20c.3-3.3 2-5.6 4-5.6s4.2 2.3 4.5 5.6z" fill="currentColor" opacity="0.75" /></>,
  pause: <><rect x="6" y="5" width="4.2" height="14" rx="1.6" fill="currentColor" /><rect x="13.8" y="5" width="4.2" height="14" rx="1.6" fill="currentColor" /></>,
  exit: <><path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /><path d="M14 8l4 4-4 4M18 12H9" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></>,
  play: <path d="M8 5.5v13a1 1 0 0 0 1.5.9l10-6.5a1 1 0 0 0 0-1.7l-10-6.6A1 1 0 0 0 8 5.5z" fill="currentColor" />,
  token: <><path d="M12 2.5l8 4.6v9.8l-8 4.6-8-4.6V7.1z" fill="var(--accent)" stroke="var(--accent-deep)" strokeWidth="1.5" /><path d="M12 7l4 2.4v5.2L12 17l-4-2.4V9.4z" fill="var(--paper)" opacity="0.35" /></>,
  coin: <><circle cx="12" cy="12" r="9.5" fill="var(--coin)" /><circle cx="12" cy="12" r="6.3" fill="none" stroke="var(--paper)" strokeOpacity="0.35" strokeWidth="2" /></>,
  start: <><circle cx="7" cy="8" r="2.6" fill="currentColor" /><circle cx="17" cy="8" r="2.6" fill="currentColor" /><circle cx="12" cy="6.5" r="3" fill="currentColor" /><path d="M2.5 19c0-3.6 2-6 4.5-6s4.5 2.4 4.5 6zM12.5 19c0-3.6 2-6 4.5-6s4.5 2.4 4.5 6z" fill="currentColor" opacity="0.7" /><path d="M7.5 18c0-4 2-6.6 4.5-6.6s4.5 2.6 4.5 6.6z" fill="currentColor" /></>,
  income: <><ellipse cx="10" cy="17" rx="7" ry="2.8" fill="currentColor" opacity="0.6" /><ellipse cx="10" cy="13.5" rx="7" ry="2.8" fill="currentColor" opacity="0.8" /><ellipse cx="10" cy="10" rx="7" ry="2.8" fill="currentColor" /><path d="M19 13V4M15.8 7.2L19 4l3.2 3.2" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></>,
  armor: <><path d="M12 2.5l8 3v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10v-6z" fill="currentColor" /><path d="M8.2 12l2.6 2.6 5-5.2" fill="none" stroke="var(--paper)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></>,
  trophy: <><path d="M7 3h10v5a5 5 0 0 1-10 0z" fill="currentColor" /><path d="M7 5H3.5c0 3 1.5 4.5 3.8 4.8M17 5h3.5c0 3-1.5 4.5-3.8 4.8" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M10.5 13h3v4h-3zM7.5 18h9v3h-9z" fill="currentColor" /></>,
  repeat: <><path d="M4 11a7 7 0 0 1 12-4.9L18 8M20 13a7 7 0 0 1-12 4.9L6 16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /><path d="M18 3.5V8h-4.5M6 20.5V16h4.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></>,
};

function UiIcon({ name, size = 18, style }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ display: 'block', flexShrink: 0, ...style }}>
      {UI_ICON_SHAPES[name]}
    </svg>
  );
}

Object.assign(window, { UiIcon });
