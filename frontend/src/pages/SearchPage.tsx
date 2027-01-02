import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Building2,
  MessageSquare,
  Search,
  TriangleAlert,
  ArrowRight,
  MapPin,
  CheckCircle,
} from 'lucide-react';
import PageTransition from '../components/PageTransition';
import {
  chatsApi,
  foundItemsApi,
  lostItemsApi,
  type FoundItemType,
  type LostItemType,
  type MessageType,
} from '../lib/api';
import {
  StaggerContainer,
  StaggerItem,
  EmptyStateIllustration,
} from '../components/animations/MotionComponents';

type SearchMessage = MessageType & { chatId: string; chatLabel: string };
type SearchTab = 'all' | 'lost' | 'found' | 'buildings' | 'messages';

const CATEGORY_NAMES: Record<Exclude<SearchTab, 'all'>, string> = {
  lost: 'Lost Items',
  found: 'Found Items',
  buildings: 'Buildings',
  messages: 'Messages',
};

const CAMPUS_BUILDINGS = [
  { id: 'b1', name: 'Main Academic Block (AB-1)', category: 'Academic', desc: 'Central administration, Computer Science, and Dean offices.', location: 'North Campus' },
  { id: 'b2', name: 'Central Library', category: 'Library', desc: '4-story study hall, digital archives, and quiet research zones.', location: 'Central Plaza' },
  { id: 'b3', name: 'Student Activity Center (SAC)', category: 'Student Hub', desc: 'Clubs, cafeteria, indoor games, and event auditorium.', location: 'South Campus' },
  { id: 'b4', name: 'Engineering Workshop & Labs', category: 'Research', desc: 'Mechanical workshops, AI robotics lab, and 3D printing studio.', location: 'East Campus' },
  { id: 'b5', name: 'Sports Complex & Gymnasium', category: 'Sports', desc: 'Basketball courts, swimming pool, and fitness center.', location: 'West Campus' },
  { id: 'b6', name: 'Science Research Center', category: 'Academic', desc: 'Physics, Chemistry, and Biotechnology research labs.', location: 'North-East Campus' },
];

export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get('q')?.trim() || '';
  const [searchInput, setSearchInput] = useState(query);

  const [activeTab, setActiveTab] = useState<SearchTab>('all');

  const [lostItems, setLostItems] = useState<LostItemType[]>([]);
  const [foundItems, setFoundItems] = useState<FoundItemType[]>([]);
  const [messages, setMessages] = useState<SearchMessage[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setSearchInput(query);
  }, [query]);

  useEffect(() => {
    const fetchSearchData = async () => {
      setLoading(true);
      try {
        const [lostRes, foundRes, chatRes] = await Promise.all([
          lostItemsApi.getAll().catch(() => ({ data: { items: [] } })),
          foundItemsApi.getAll().catch(() => ({ data: { items: [] } })),
          chatsApi.getAll().catch(() => ({ data: { chats: [] } })),
        ]);

        setLostItems(lostRes.data.items || []);
        setFoundItems(foundRes.data.items || []);

        const chatMessages = await Promise.all(
          (chatRes.data.chats || []).map(async (chat) => {
            try {
              const res = await chatsApi.getMessages(chat._id);
              return (res.data.messages || []).map((message) => ({
                ...message,
                chatId: chat._id,
                chatLabel:
                  chat.itemPreview?.itemName
                    ? `Item: ${chat.itemPreview.itemName}`
                    : `Chat #${chat._id.slice(-4)}`,
              }));
            } catch {
              return [];
            }
          }),
        );

        setMessages(chatMessages.flat());
      } catch (error) {
        console.error('Search data load failed', error);
      } finally {
        setLoading(false);
      }
    };

    fetchSearchData();
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchInput.trim()) {
      setSearchParams({ q: searchInput.trim() });
    } else {
      setSearchParams({});
    }
  };

  const normalizedQuery = searchInput.trim().toLowerCase();

  const filteredLost = useMemo(
    () =>
      lostItems.filter((item) =>
        [item.itemName, item.description, item.category, item.lostLocation, item.brand, item.color]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(normalizedQuery),
      ),
    [lostItems, normalizedQuery],
  );

  const filteredFound = useMemo(
    () =>
      foundItems.filter((item) =>
        [item.itemName, item.description, item.category, item.foundLocation, item.condition]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(normalizedQuery),
      ),
    [foundItems, normalizedQuery],
  );

  const filteredBuildings = useMemo(
    () =>
      CAMPUS_BUILDINGS.filter((b) =>
        [b.name, b.category, b.desc, b.location]
          .join(' ')
          .toLowerCase()
          .includes(normalizedQuery),
      ),
    [normalizedQuery],
  );

  const filteredMessages = useMemo(
    () =>
      messages.filter((msg) =>
        (msg.text || '').toLowerCase().includes(normalizedQuery),
      ),
    [messages, normalizedQuery],
  );

  const totalResults = filteredLost.length + filteredFound.length + filteredBuildings.length + filteredMessages.length;
  const categoryCounts = {
    lost: filteredLost.length,
    found: filteredFound.length,
    buildings: filteredBuildings.length,
    messages: filteredMessages.length,
  };
  const emptyCategory = activeTab !== 'all' && categoryCounts[activeTab] === 0
    ? CATEGORY_NAMES[activeTab]
    : null;

  return (
    <PageTransition className="space-y-6 py-2 pb-24 max-w-7xl mx-auto">
      {/* 1. Hero Search Banner */}
      <div className="glass-hero-banner relative p-6 sm:p-8 lg:p-10 rounded-3xl border border-indigo-500/20 shadow-xl overflow-hidden">
        <div className="relative z-10 max-w-3xl space-y-4">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-black uppercase tracking-wider text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-xs">
              <Search size={12} /> University Directory Search
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-slate-900 dark:text-white">
            {query ? `Results for "${query}"` : 'Explore CampusConnect Directory'}
          </h1>
          <p className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300 font-medium">
            Search lost items, found items, campus buildings, and chat messages in real time.
          </p>

          <form onSubmit={handleSearchSubmit} className="relative mt-4 max-w-xl">
            <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by title, description, category, location..."
              className="dash-input h-12 w-full pl-11 pr-28 text-xs sm:text-sm font-semibold rounded-2xl"
            />
            <button
              type="submit"
              className="dash-btn-primary absolute right-1.5 top-1/2 -translate-y-1/2 py-2 px-4 text-xs font-bold shadow-xs"
            >
              Search
            </button>
          </form>
        </div>
      </div>

      {/* 2. Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {([
          { id: 'all', label: `All Results (${totalResults})` },
          { id: 'lost', label: `Lost Items (${filteredLost.length})` },
          { id: 'found', label: `Found Items (${filteredFound.length})` },
          { id: 'buildings', label: `Buildings (${filteredBuildings.length})` },
          { id: 'messages', label: `Messages (${filteredMessages.length})` },
        ] as const).map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-pressed={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition-all ${
              activeTab === tab.id
                ? 'bg-indigo-600 text-white shadow-xs scale-102'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-16 text-center">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
          <p className="mt-2 text-xs text-slate-400">Searching university database...</p>
        </div>
      ) : totalResults === 0 && activeTab === 'all' ? (
        <div className="glass-panel p-12 text-center rounded-3xl space-y-3">
          <EmptyStateIllustration type="search" />
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">No search matches found</h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            {searchInput ? `No records matched "${searchInput}". Try adjusting your keywords.` : 'Enter keywords above to start searching.'}
          </p>
        </div>
      ) : emptyCategory ? (
        <div role="status" className="glass-panel p-8 sm:p-12 text-center rounded-3xl space-y-3">
          <EmptyStateIllustration type="search" />
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
            No matches in {emptyCategory}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {normalizedQuery
              ? `No ${emptyCategory.toLowerCase()} matched your search. Try different keywords or view all results.`
              : `There are no ${emptyCategory.toLowerCase()} to show right now. View all results to explore other categories.`}
          </p>
          <button type="button" onClick={() => setActiveTab('all')} className="dash-btn-primary px-4 py-2 text-xs font-bold">
            View all results
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Lost Items */}
          {(activeTab === 'all' || activeTab === 'lost') && filteredLost.length > 0 && (
            <section className="space-y-4">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-slate-100">
                <TriangleAlert size={18} className="text-rose-500" /> Lost Items ({filteredLost.length})
              </h2>
              <StaggerContainer staggerDelay={0.05} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredLost.map((item) => (
                  <StaggerItem key={item._id}>
                    <Link
                      to={`/lost-items/${item._id}`}
                      className="glass-panel p-5 space-y-3 transition-all duration-200 hover:-translate-y-1 hover:shadow-lg block rounded-2xl border border-rose-500/20"
                    >
                      <div className="flex items-start justify-between">
                        <span className="rounded-full bg-rose-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase text-rose-600 border border-rose-500/20">
                          {item.category}
                        </span>
                        <span className="text-[11px] text-slate-400">{new Date(item.lostDate).toLocaleDateString()}</span>
                      </div>
                      <h3 className="text-sm font-bold truncate text-slate-900 dark:text-slate-100">{item.itemName}</h3>
                      <p className="text-xs line-clamp-2 text-slate-500 dark:text-slate-400">{item.description}</p>
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-400">
                        <MapPin size={13} className="text-rose-500" />
                        <span className="truncate">{item.lostLocation}</span>
                      </div>
                    </Link>
                  </StaggerItem>
                ))}
              </StaggerContainer>
            </section>
          )}

          {/* Found Items */}
          {(activeTab === 'all' || activeTab === 'found') && filteredFound.length > 0 && (
            <section className="space-y-4">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-slate-100">
                <CheckCircle size={18} className="text-emerald-500" /> Found Items ({filteredFound.length})
              </h2>
              <StaggerContainer staggerDelay={0.05} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredFound.map((item) => (
                  <StaggerItem key={item._id}>
                    <Link
                      to={`/found-items/${item._id}`}
                      className="glass-panel p-5 space-y-3 transition-all duration-200 hover:-translate-y-1 hover:shadow-lg block rounded-2xl border border-emerald-500/20"
                    >
                      <div className="flex items-start justify-between">
                        <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-600 border border-emerald-500/20">
                          {item.category}
                        </span>
                        <span className="text-[11px] text-slate-400">{new Date(item.foundDate).toLocaleDateString()}</span>
                      </div>
                      <h3 className="text-sm font-bold truncate text-slate-900 dark:text-slate-100">{item.itemName}</h3>
                      <p className="text-xs line-clamp-2 text-slate-500 dark:text-slate-400">{item.description}</p>
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-400">
                        <MapPin size={13} className="text-emerald-500" />
                        <span className="truncate">{item.foundLocation}</span>
                      </div>
                    </Link>
                  </StaggerItem>
                ))}
              </StaggerContainer>
            </section>
          )}

          {/* Campus Buildings */}
          {(activeTab === 'all' || activeTab === 'buildings') && filteredBuildings.length > 0 && (
            <section className="space-y-4">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-slate-100">
                <Building2 size={18} className="text-indigo-500" /> Campus Landmarks ({filteredBuildings.length})
              </h2>
              <StaggerContainer staggerDelay={0.05} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredBuildings.map((building) => (
                  <StaggerItem key={building.id}>
                    <div className="glass-panel p-5 space-y-3 rounded-2xl border border-slate-200/60 dark:border-slate-800 transition hover:-translate-y-1 hover:shadow-lg">
                      <div className="flex items-center justify-between">
                        <span className="rounded-full bg-indigo-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase text-indigo-600 border border-indigo-500/20">
                          {building.category}
                        </span>
                        <span className="text-[11px] text-slate-400">{building.location}</span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{building.name}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{building.desc}</p>
                      <Link
                        to="/campus-map"
                        className="inline-flex items-center gap-1 text-xs font-bold text-indigo-500 hover:underline pt-1"
                      >
                        View on Campus Map <ArrowRight size={12} />
                      </Link>
                    </div>
                  </StaggerItem>
                ))}
              </StaggerContainer>
            </section>
          )}

          {/* Messages */}
          {(activeTab === 'all' || activeTab === 'messages') && filteredMessages.length > 0 && (
            <section className="space-y-4">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-slate-100">
                <MessageSquare size={18} className="text-indigo-500" /> Chat Messages ({filteredMessages.length})
              </h2>
              <StaggerContainer staggerDelay={0.04} className="space-y-2">
                {filteredMessages.map((msg) => (
                  <StaggerItem key={msg._id}>
                    <Link
                      to="/messages"
                      className="glass-panel p-4 flex items-center justify-between block rounded-2xl border border-slate-200/60 dark:border-slate-800 hover:bg-indigo-50/20 transition"
                    >
                      <div className="min-w-0 pr-4">
                        <p className="text-xs font-bold text-indigo-500">{msg.chatLabel}</p>
                        <p className="text-xs font-medium truncate mt-0.5 text-slate-800 dark:text-slate-200">{msg.text}</p>
                      </div>
                      <span className="shrink-0 text-[10px] text-slate-400 font-mono">
                        {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </Link>
                  </StaggerItem>
                ))}
              </StaggerContainer>
            </section>
          )}
        </div>
      )}
    </PageTransition>
  );
}
