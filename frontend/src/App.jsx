import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'https://aayushbhai.onrender.com').replace(/\/$/, '');
const PROFILE_KEY = 'clubhive.public-user-id';
const NAV_ITEMS = [
  { id: 'discover', label: 'Discover events', icon: '◈' },
  { id: 'registrations', label: 'My registrations', icon: '▤' },
  { id: 'organizer', label: 'Organizer studio', icon: '✳' },
  { id: 'reports', label: 'Reports', icon: '▥' },
];

async function api(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
    });
  } catch {
    throw new Error('Could not reach the campus API. It may be waking up; try again shortly.');
  }

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json')
    ? await response.json().catch(() => null)
    : null;
  if (!response.ok) {
    const reason = [payload?.error, payload?.details || payload?.message].filter(Boolean).join(': ')
      || `Request failed (${response.status}).`;
    const error = new Error(reason);
    error.status = response.status;
    throw error;
  }
  return payload;
}

function Icon({ children, className = '' }) {
  return <span className={`icon ${className}`} aria-hidden="true">{children}</span>;
}

function formatDate(value) {
  if (!value) return 'Recently added';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Recently added';
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
}

function eventTone(event) {
  const title = (event.title || '').toLowerCase();
  if (title.includes('music') || title.includes('open-mic') || title.includes('acoustic')) return 'rose';
  if (title.includes('design') || title.includes('figma') || title.includes('zine')) return 'lilac';
  if (title.includes('study') || title.includes('final')) return 'mint';
  if (title.includes('pitch') || title.includes('build')) return 'gold';
  return 'blue';
}

function App() {
  const [view, setView] = useState('discover');
  const [events, setEvents] = useState([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [apiMessage, setApiMessage] = useState('Connecting to the public event API');
  const [profileId, setProfileId] = useState(() => localStorage.getItem(PROFILE_KEY) || '');
  const [users, setUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All events');
  const [detail, setDetail] = useState(null);
  const [myRegistrations, setMyRegistrations] = useState([]);
  const [attendees, setAttendees] = useState(null);
  const [attendeeEvent, setAttendeeEvent] = useState(null);
  const [reportRows, setReportRows] = useState([]);
  const [loadingPanel, setLoadingPanel] = useState(false);
  const [toast, setToast] = useState(null);
  const [busyEvent, setBusyEvent] = useState('');
  const searchRef = useRef(null);

  const notify = useCallback((message, kind = 'success') => {
    setToast({ message, kind });
    window.clearTimeout(notify.timer);
    notify.timer = window.setTimeout(() => setToast(null), 3800);
  }, []);

  const loadEvents = useCallback(async (quiet = false) => {
    if (!quiet) setLoadingEvents(true);
    try {
      const data = await api('/api/events');
      setEvents(Array.isArray(data) ? data : []);
      setApiMessage('Live data from the campus API');
      return Array.isArray(data) ? data : [];
    } catch (error) {
      setApiMessage('API connection needs attention');
      notify(error.message, 'error');
      return [];
    } finally {
      setLoadingEvents(false);
    }
  }, [notify]);

  useEffect(() => { loadEvents(); }, [loadEvents]);

  useEffect(() => {
    api('/api/users').then((data) => {
      const rows = Array.isArray(data) ? data : [];
      setUsers(rows);
      if (!rows.some((user) => user.id === profileId)) {
        const nextId = rows[0]?.id || '';
        setProfileId(nextId);
        if (nextId) localStorage.setItem(PROFILE_KEY, nextId);
        else localStorage.removeItem(PROFILE_KEY);
      }
    }).catch((error) => {
      notify(`Could not load users: ${error.message}`, 'error');
    }).finally(() => setLoadingUsers(false));
  }, [notify]);

  const selectedUser = users.find((user) => user.id === profileId) || null;
  const isOrganizer = (selectedUser?.role || '').toLowerCase().includes('organ');

  useEffect(() => {
    if (!profileId) {
      setMyRegistrations([]);
      return;
    }
    let active = true;
    api(`/api/me/registrations?user_id=${encodeURIComponent(profileId)}`)
      .then((data) => { if (active) setMyRegistrations(Array.isArray(data) ? data : []); })
      .catch((error) => { if (active) notify(error.message, 'error'); })
      .finally(() => { if (active) setLoadingPanel(false); });
    return () => { active = false; };
  }, [profileId, notify]);

  useEffect(() => {
    const focusSearch = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', focusSearch);
    return () => window.removeEventListener('keydown', focusSearch);
  }, []);

  const openEvent = async (event) => {
    setBusyEvent(event.id);
    try {
      const data = await api(`/api/events/${encodeURIComponent(event.id)}`);
      setDetail(data);
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setBusyEvent('');
    }
  };

  const selectUser = (id) => {
    setProfileId(id);
    setLoadingPanel(true);
    if (!(users.find((user) => user.id === id)?.role || '').toLowerCase().includes('organ')) setView('discover');
    setAttendeeEvent(null);
    setAttendees(null);
    if (id) localStorage.setItem(PROFILE_KEY, id);
    else localStorage.removeItem(PROFILE_KEY);
  };

  const loadMyRegistrations = async () => {
    if (!profileId) {
      notify('Select a user from the user list first.', 'error');
      return;
    }
    setView('registrations');
  };

  const registerFor = async (event) => {
    if (!profileId) {
      notify('Add your existing database user ID in the profile panel first.', 'error');
      return;
    }
    setBusyEvent(event.id);
    try {
      await api('/api/registrations', {
        method: 'POST',
        body: JSON.stringify({ user_id: profileId, event_id: event.id }),
      });
      notify('You’re on the list. Registration created.');
      await loadEvents(true);
      try {
        const registrations = await api(`/api/me/registrations?user_id=${encodeURIComponent(profileId)}`);
        setMyRegistrations(Array.isArray(registrations) ? registrations : []);
      } catch {
        setMyRegistrations((current) => [...current, { event_id: event.id, events: event }]);
      }
      if (detail?.id === event.id) setDetail(null);
    } catch (error) {
      notify(error.status === 409 ? error.message : error.message, 'error');
    } finally {
      setBusyEvent('');
    }
  };

  const deregisterFrom = async (event) => {
    if (!profileId) return;
    setBusyEvent(event.id);
    try {
      await api('/api/registrations', {
        method: 'DELETE',
        body: JSON.stringify({ user_id: profileId, event_id: event.id }),
      });
      notify('Registration removed.');
      setMyRegistrations((current) => current.filter((row) => row.event_id !== event.id));
      const refreshedEvents = await loadEvents(true);
      if (detail?.id === event.id) setDetail(refreshedEvents.find((item) => item.id === event.id) || null);
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setBusyEvent('');
    }
  };

  const registeredEventIds = new Set(myRegistrations.map((row) => row.event_id));

  const loadAttendees = async (event) => {
    setAttendeeEvent(event);
    setAttendees(null);
    setLoadingPanel(true);
    try {
      const data = await api(`/api/events/${encodeURIComponent(event.id)}/registrations`);
      setAttendees(Array.isArray(data) ? data : []);
    } catch (error) {
      notify(error.message, 'error');
      setAttendees([]);
    } finally {
      setLoadingPanel(false);
    }
  };

  const loadReports = async () => {
    setView('reports');
    setLoadingPanel(true);
    try {
      const currentEvents = events.length ? events : await loadEvents(true);
      const rows = await Promise.all(currentEvents.map(async (event) => {
        try {
          const registrants = await api(`/api/events/${encodeURIComponent(event.id)}/registrations`);
          return { ...event, registered: Array.isArray(registrants) ? registrants.length : 0 };
        } catch {
          return { ...event, registered: null };
        }
      }));
      setReportRows(rows);
    } finally {
      setLoadingPanel(false);
    }
  };

  const filteredEvents = useMemo(() => events.filter((event) => {
    const matchesQuery = `${event.title || ''} ${event.organizer_id || ''} ${event.status || ''}`
      .toLowerCase().includes(query.toLowerCase());
    const isOpen = (event.status || '').toLowerCase() === 'open';
    const matchesFilter = filter === 'All events' || (filter === 'Open' ? isOpen : !isOpen);
    return matchesQuery && matchesFilter;
  }), [events, query, filter]);

  const openCount = events.filter((event) => (event.status || '').toLowerCase() === 'open').length;
  const totalSeats = events.reduce((sum, event) => sum + Math.max(0, (Number(event.capacity) || 0) - (Number(event.registered_count) || 0)), 0);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <button className="brand" onClick={() => setView('discover')} aria-label="ClubHive home">
            <span className="brand-mark"><Icon>✳</Icon></span>
            <span>club<span className="brand-heavy">hive</span></span>
          </button>
          <nav className="primary-nav" aria-label="Main navigation">
            {NAV_ITEMS.filter((item) => item.id !== 'organizer' || isOrganizer).map((item) => (
              <button
                key={item.id}
                className={`nav-link ${view === item.id ? 'active' : ''}`}
                onClick={() => item.id === 'registrations' ? loadMyRegistrations() : item.id === 'reports' ? loadReports() : setView(item.id)}
              >
                <Icon>{item.icon}</Icon><span>{item.label}</span>
              </button>
            ))}
          </nav>
          <div className="api-indicator" title={apiMessage}>
            <span className={`status-dot ${apiMessage.includes('attention') ? 'offline' : ''}`} />
            <span className="api-indicator-text">Public API</span>
          </div>
          <button className="mobile-menu" aria-label="Open navigation" onClick={() => setView(view === 'discover' ? 'organizer' : 'discover')}>☰</button>
        </div>
      </header>

      <main className="page-wrap">
        <div className="welcome-row">
          <div className="eyebrow"><span className="eyebrow-line" /> CAMPUS LIFE, IN ONE PLACE</div>
          <span className="live-label"><span className="status-dot" /> {apiMessage}</span>
        </div>

        <div className="layout-grid">
          <section className="main-column">
            {view === 'discover' && (
              <>
                <section className="hero-card">
                  <div className="hero-copy">
                    <span className="hero-kicker">YOUR CAMPUS, HAPPENING</span>
                    <h1>Make room for<br /><em>something new.</em></h1>
                    <p>Find your people, try a new thing, and make this week one to remember.</p>
                    <button className="button button-cream" onClick={() => document.getElementById('event-list')?.scrollIntoView({ behavior: 'smooth' })}>
                      Explore events <span aria-hidden="true">↘</span>
                    </button>
                  </div>
                  <div className="hero-art" aria-hidden="true">
                    <div className="hero-sun" />
                    <div className="hero-ring ring-one" />
                    <div className="hero-ring ring-two" />
                    <div className="hero-note note-one">meet<br />someone</div>
                    <div className="hero-note note-two">make<br />something</div>
                    <span className="hero-spark spark-one">✳</span><span className="hero-spark spark-two">✦</span>
                    <div className="hero-caption">GOOD THINGS<br />HAPPEN HERE</div>
                  </div>
                  <div className="hero-bottom"><span>Scroll to find your next thing</span><span>01 — 04</span></div>
                </section>

                <section className="stats-strip" aria-label="Event statistics">
                  <div><span className="stat-number">{events.length}</span><span className="stat-label">Campus events</span></div>
                  <div><span className="stat-number">{openCount}</span><span className="stat-label">Open to join</span></div>
                  <div><span className="stat-number">{totalSeats || '—'}</span><span className="stat-label">Seats remaining</span></div>
                  <div className="stats-note">A little less scrolling.<br /><strong>A lot more showing up.</strong></div>
                </section>

                <section className="section-block" id="event-list">
                  <div className="section-heading">
                    <div><div className="eyebrow">THE CAMPUS CALENDAR</div><h2>Find your next thing<span className="period">.</span></h2></div>
                    <span className="result-count">{filteredEvents.length} {filteredEvents.length === 1 ? 'event' : 'events'}</span>
                  </div>
                  <div className="event-tools">
                    <label className="search-box"><Icon>⌕</Icon><input ref={searchRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search events or organizers" /><kbd>⌘ K</kbd></label>
                    <div className="filter-tabs" aria-label="Filter events">
                      {['All events', 'Open', 'Closed'].map((choice) => <button key={choice} onClick={() => setFilter(choice)} className={filter === choice ? 'selected' : ''}>{choice}</button>)}
                    </div>
                  </div>

                  {loadingEvents ? <LoadingState label="Gathering the campus calendar…" /> : filteredEvents.length ? (
                    <div className="event-grid">
                      {filteredEvents.map((event, index) => <EventCard key={event.id} event={event} index={index} busy={busyEvent === event.id} isRegistered={registeredEventIds.has(event.id)} onOpen={() => openEvent(event)} onRegister={() => registerFor(event)} onDeregister={() => deregisterFrom(event)} />)}
                    </div>
                  ) : <EmptyState icon="◌" title="No events found" copy={events.length ? 'Try another search or filter.' : 'The event feed is empty right now. Check back soon.'} action={!events.length ? <button className="text-button" onClick={() => loadEvents()}>Refresh calendar ↗</button> : null} />}
                </section>
              </>
            )}

            {view === 'registrations' && (
              <section className="panel-page">
                <SectionIntro eyebrow="YOUR CAMPUS PLANS" title="My registrations" copy="The events you’ve saved a seat for, all in one tidy place." />
                {!profileId ? <EmptyState icon="◎" title="Choose a user" copy="Select a user from the list to see their registrations." />
                  : loadingPanel ? <LoadingState label="Finding your registrations…" />
                    : myRegistrations.length ? <div className="event-grid compact-grid">{myRegistrations.map((registration, index) => {
                      const event = registration.events || events.find((item) => item.id === registration.event_id) || { id: registration.event_id, title: 'Campus event', status: 'open' };
                      return <EventCard key={registration.id || registration.event_id} event={{ ...event, registeredAt: registration.created_at }} index={index} busy={busyEvent === event.id} isRegistered onOpen={() => openEvent(event)} onDeregister={() => deregisterFrom(event)} />;
                    })}</div>
                      : <EmptyState icon="▤" title="Nothing on your calendar yet" copy="There’s always something happening. Find an event and grab a seat." action={<button className="button button-primary" onClick={() => setView('discover')}>Browse events <span>↗</span></button>} />}
              </section>
            )}

            {view === 'organizer' && isOrganizer && (
              <section className="panel-page">
                <SectionIntro eyebrow="THE ORGANIZER STUDIO" title="People make the event." copy="Choose an event to see its registration list. This view is public and has no organizer sign-in." />
                <div className="callout callout-warm"><Icon>✳</Icon><span><strong>Open attendee lists</strong> — the API is public by request, so any visitor can view a list.</span></div>
                {loadingEvents ? <LoadingState label="Loading events…" /> : <div className="organizer-list">
                  {events.filter((event) => event.organizer_id === profileId).map((event, index) => <article className="organizer-row" key={event.id}>
                    <div className={`mini-art tone-${eventTone(event)}`}><span>{['✳', '◌', '✦', '⌁'][index % 4]}</span></div>
                    <div className="organizer-event-info"><span className="eyebrow">{(event.status || 'status not set').toUpperCase()}</span><h3>{event.title || 'Untitled campus event'}</h3><p>{event.registered_count ?? 0} / {event.capacity ?? '—'} registered · {Math.max(0, (Number(event.capacity) || 0) - (Number(event.registered_count) || 0))} seats left · organizer <code>{shortId(event.organizer_id)}</code></p></div>
                    <button className="button button-outline" onClick={() => loadAttendees(event)}>View attendees <span>↗</span></button>
                  </article>)}
                  {!events.some((event) => event.organizer_id === profileId) && <EmptyState icon="✳" title="No events to manage" copy="This organizer has no events in the campus calendar yet." />}
                </div>}
                {attendeeEvent && <AttendeePanel event={attendeeEvent} attendees={attendees} loading={loadingPanel} onClose={() => { setAttendeeEvent(null); setAttendees(null); }} />}
              </section>
            )}

            {view === 'reports' && (
              <section className="panel-page">
                <SectionIntro eyebrow="THE BIG PICTURE" title="Campus, at a glance." copy="Live event totals and attendee counts, assembled from the public API." action={<button className="button button-outline" onClick={loadReports}>↻ Refresh report</button>} />
                <div className="report-stats">
                  <Metric label="Total events" value={events.length} note="in the campus feed" accent="burgundy" />
                  <Metric label="Open events" value={openCount} note="ready for registrations" accent="orange" />
                  <Metric label="Total seats" value={totalSeats || '—'} note="listed capacity" accent="green" />
                  <Metric label="Registrations" value={reportRows.reduce((sum, row) => sum + (row.registered || 0), 0)} note="from available attendee lists" accent="lilac" />
                </div>
                <div className="ledger-card">
                  <div className="ledger-head"><div><div className="eyebrow">LIVE DIRECTORY</div><h3>Event capacity &amp; registrations</h3></div><span className="read-only"><Icon>◉</Icon> API data</span></div>
                  {loadingPanel ? <LoadingState label="Counting registrations…" /> : <div className="table-scroll"><table><thead><tr><th>Event</th><th>Organizer ID</th><th>Status</th><th>Registered / seats</th></tr></thead><tbody>{(reportRows.length ? reportRows : events).map((row) => <tr key={row.id}><td><button className="table-event" onClick={() => openEvent(row)}>{row.title || 'Untitled campus event'}</button><small>{shortId(row.id)}</small></td><td><code>{shortId(row.organizer_id)}</code></td><td><StatusPill status={row.status} /></td><td>{row.registered == null ? <span className="muted">Unavailable</span> : <strong>{row.registered}</strong>} <span className="muted">/ {row.capacity ?? '—'}</span></td></tr>)}</tbody></table></div>}
                  {!loadingPanel && !reportRows.length && <button className="text-button report-load" onClick={loadReports}>Load attendee counts ↗</button>}
                </div>
              </section>
            )}
          </section>

          <aside className="side-column">
            <section className="profile-card">
              <div className="profile-card-top"><div className="avatar">{(selectedUser?.email || 'U').slice(0, 1).toUpperCase()}</div><div><span className="eyebrow">CURRENT USER</span><h3>{selectedUser?.email || 'Choose a user'}</h3></div><span className="profile-edit">⌄</span></div>
              <p>Choose an existing campus account to manage registrations and role specific views.</p>
              <label className="field-label" htmlFor="profile-user">Select user</label>
              <select id="profile-user" className="profile-input" value={profileId} onChange={(event) => selectUser(event.target.value)} disabled={loadingUsers || !users.length}>
                <option value="">{loadingUsers ? 'Loading users…' : users.length ? 'Select a user' : 'No users available'}</option>
                {users.map((user) => <option key={user.id} value={user.id}>{user.email} · {user.role || 'user'}</option>)}
              </select>
              {selectedUser && <div className="role-badge">{selectedUser.role || 'User'}</div>}
              <div className="privacy-note"><Icon>◇</Icon><span>Select a student to register or view their plans. Organizers can open attendee lists for their events.</span></div>
            </section>

            <section className="side-card this-week">
              <div className="side-card-head"><span className="eyebrow">THE PULSE</span><span className="tiny-spark">✳</span></div>
              <h3>Good things<br />are on the way.</h3>
              <div className="pulse-bar"><span style={{ width: `${events.length ? Math.max(18, Math.min(100, openCount / events.length * 100)) : 0}%` }} /></div>
              <p><strong>{openCount}</strong> open {openCount === 1 ? 'event' : 'events'} on the calendar right now.</p>
            </section>

            <section className="side-card api-card">
              <div className="api-card-icon"><Icon>⌘</Icon></div><div className="eyebrow">CONNECTED SOURCE</div><h3>Campus events API</h3>
              <p>Every event and registration on this page comes from the live backend.</p>
              <code className="api-url">aayushbhai.onrender.com</code>
              <div className="endpoint-list"><div><span className="method get">GET</span><code>/api/events</code></div><div><span className="method post">POST</span><code>/api/registrations</code></div><div><span className="method get">DELETE</span><code>/api/registrations</code></div></div>
            </section>

            <div className="side-footer"><span>Made for campus people</span><span>✳ &nbsp;ClubHive</span></div>
          </aside>
        </div>
      </main>

      {detail && <EventModal event={detail} busy={busyEvent === detail.id} isRegistered={registeredEventIds.has(detail.id)} onClose={() => setDetail(null)} onRegister={() => registerFor(detail)} onDeregister={() => deregisterFrom(detail)} />}
      {toast && <div className={`toast ${toast.kind}`} role="status"><span>{toast.kind === 'success' ? '✓' : '!'}</span>{toast.message}<button aria-label="Dismiss" onClick={() => setToast(null)}>×</button></div>}
    </div>
  );
}

function shortId(id) {
  if (!id) return '—';
  const text = String(id);
  return text.length > 18 ? `${text.slice(0, 8)}…${text.slice(-5)}` : text;
}

function SectionIntro({ eyebrow, title, copy, action }) {
  return <div className="panel-intro"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{copy}</p></div>{action}</div>;
}

function StatusPill({ status }) {
  const value = status || 'unknown';
  const open = value.toLowerCase() === 'open';
  return <span className={`status-pill ${open ? 'is-open' : 'is-closed'}`}><span />{value}</span>;
}

function EventCard({ event, index, onOpen, onRegister, onDeregister, isRegistered = false, busy }) {
  const tone = eventTone(event);
  const open = (event.status || '').toLowerCase() === 'open';
  const capacity = Number(event.capacity);
  const registered = Number(event.registered_count) || 0;
  const remaining = Number.isFinite(capacity) ? Math.max(0, capacity - registered) : null;
  const full = remaining === 0;
  return (
    <article className="event-card" style={{ '--card-index': index % 6 }}>
      <button className={`event-art tone-${tone}`} onClick={onOpen} aria-label={`View ${event.title || 'event'} details`}>
        <span className="art-index">EVENT / {String(index + 1).padStart(2, '0')}</span>
        <span className="art-ornament ornament-a">✳</span><span className="art-ornament ornament-b">✦</span>
        <span className="art-shape shape-one" /><span className="art-shape shape-two" />
        <span className="art-word">{artWord(event.title)}</span><span className="art-arrow">↗</span>
      </button>
      <div className="event-content">
        <div className="event-meta"><StatusPill status={event.status} /><span className="event-meta-spacer" /><span className="seat-meta"><Icon>♧</Icon> {remaining == null ? '—' : `${remaining} left / ${capacity}`}</span></div>
        <button className="event-title-button" onClick={onOpen}><h3>{event.title || 'Untitled campus event'}</h3></button>
        <div className="event-organizer"><span className="organizer-avatar">{String(event.organizer_id || 'C').slice(0, 1).toUpperCase()}</span><span>Organizer</span><code>{shortId(event.organizer_id)}</code></div>
        <div className="event-bottom"><span className="date-label">{event.registeredAt ? `Registered ${formatDate(event.registeredAt)}` : 'Campus calendar'}</span>{isRegistered && onDeregister ? <button className="join-button deregister-button" disabled={busy} onClick={onDeregister}>{busy ? 'Removing…' : 'Deregister'} <span>×</span></button> : onRegister ? <button className={`join-button ${!open || full ? 'disabled' : ''}`} disabled={!open || full || busy} onClick={onRegister}>{busy ? 'Joining…' : full ? 'Full' : open ? 'Register' : 'Closed'} <span>↗</span></button> : null}</div>
      </div>
    </article>
  );
}

function artWord(title = '') {
  const words = title.split(/\s+/).filter(Boolean);
  return words.length > 2 ? `${words[0]}\n${words[1]}` : (title || 'YOUR NEXT THING').toUpperCase();
}

function LoadingState({ label }) {
  return <div className="loading-state"><span className="spinner" /><span>{label}</span></div>;
}

function EmptyState({ icon, title, copy, action }) {
  return <div className="empty-state"><span className="empty-icon">{icon}</span><h3>{title}</h3><p>{copy}</p>{action}</div>;
}

function Metric({ label, value, note, accent }) {
  return <div className={`metric-card metric-${accent}`}><span className="eyebrow">{label}</span><strong>{value}</strong><span>{note}</span></div>;
}

function AttendeePanel({ event, attendees, loading, onClose }) {
  return <section className="attendee-panel">
    <div className="attendee-panel-head"><div><div className="eyebrow">PUBLIC ATTENDEE LIST</div><h3>{event.title}</h3></div><button className="icon-button" onClick={onClose} aria-label="Close attendee list">×</button></div>
    {loading ? <LoadingState label="Loading registrations…" /> : attendees?.length ? <div className="attendee-list">{attendees.map((registration, index) => {
      const user = registration.users || {};
      return <div className="attendee-row" key={registration.id || index}><span className="attendee-avatar">{(user.email || registration.user_id || 'U').slice(0, 1).toUpperCase()}</span><div><strong>{user.email || shortId(registration.user_id)}</strong><small>{user.role || 'Attendee'} · registered {formatDate(registration.created_at)}</small></div><span className="attendee-check">✓</span></div>;
    })}</div> : <EmptyState icon="◌" title="No registrations yet" copy="When people join this event, they’ll appear here." />}
  </section>;
}

function EventModal({ event, busy, isRegistered, onClose, onRegister, onDeregister }) {
  const capacity = Number(event.capacity);
  const registered = Number(event.registered_count) || 0;
  const remaining = Number.isFinite(capacity) ? Math.max(0, capacity - registered) : null;
  useEffect(() => {
    const closeOnEscape = (event) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);
  return <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <section className="event-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <button className="modal-close" onClick={onClose} aria-label="Close event details">×</button>
      <div className={`modal-art tone-${eventTone(event)}`}><span className="art-ornament">✳</span><span className="modal-art-label">CAMPUS EVENT</span><span className="modal-art-title">{event.title || 'Untitled campus event'}</span></div>
      <div className="modal-body"><div className="event-meta"><StatusPill status={event.status} /><span className="seat-meta"><Icon>♧</Icon> {remaining == null ? '— seats' : `${remaining} seats left of ${capacity}`}</span></div><h2 id="modal-title">{event.title || 'Untitled campus event'}</h2><p className="modal-copy">A campus gathering hosted by <code>{shortId(event.organizer_id)}</code>. {isRegistered ? 'You are registered for this event.' : 'Register to save a place.'}</p><div className="modal-details"><div><span className="eyebrow">EVENT ID</span><code>{event.id}</code></div><div><span className="eyebrow">ORGANIZER ID</span><code>{event.organizer_id || '—'}</code></div></div><div className="modal-actions">{isRegistered ? <button className="button button-outline" onClick={onDeregister} disabled={busy}>{busy ? 'Removing…' : 'Deregister'}</button> : <button className="button button-primary" onClick={onRegister} disabled={(event.status || '').toLowerCase() !== 'open' || busy || remaining === 0}>{busy ? 'Registering…' : 'Register for event ↗'}</button>}<button className="button button-outline" onClick={onClose}>Back to events</button></div></div>
    </section>
  </div>;
}

export default App;
