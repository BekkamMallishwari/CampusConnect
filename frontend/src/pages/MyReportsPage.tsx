import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { Plus, BadgeInfo, Layers3, Search, PackageSearch } from 'lucide-react';
import { lostItemsApi, foundItemsApi, type LostItemType, type FoundItemType } from '../lib/api';
import ItemCard from '../components/ItemCard';
import PageTransition from '../components/PageTransition';
import { GridSkeleton } from '../components/LoadingSkeleton';
import {
  StaggerContainer,
  StaggerItem,
  AnimatedNumber,
  LostItemAnimatedVisual,
  FoundItemAnimatedVisual,
} from '../components/animations/MotionComponents';

export default function MyReportsPage() {
  const [activeTab, setActiveTab] = useState<'lost' | 'found'>('lost');
  const [lostItems, setLostItems] = useState<LostItemType[]>([]);
  const [foundItems, setFoundItems] = useState<FoundItemType[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchReports = async () => {
    setLoading(true);
    try {
      const [lostRes, foundRes] = await Promise.all([
        lostItemsApi.getMyItems(),
        foundItemsApi.getMyItems(),
      ]);
      setLostItems(lostRes.data.items);
      setFoundItems(foundRes.data.items);
    } catch {
      toast.error('Failed to load your reports.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, []);

  const handleDeleteLost = async (id: string) => {
    if (!confirm('Are you sure you want to remove this lost item report?')) return;
    try {
      await lostItemsApi.delete(id);
      toast.success('Report removed.');
      setLostItems(lostItems.filter((i) => i._id !== id));
    } catch {
      toast.error('Failed to remove report.');
    }
  };

  const handleDeleteFound = async (id: string) => {
    if (!confirm('Are you sure you want to remove this found item report?')) return;
    try {
      await foundItemsApi.delete(id);
      toast.success('Report removed.');
      setFoundItems(foundItems.filter((i) => i._id !== id));
    } catch {
      toast.error('Failed to remove report.');
    }
  };

  return (
    <PageTransition className="space-y-6 py-2 pb-24 max-w-7xl mx-auto">
      {/* Hero Glass Banner */}
      <div className="glass-hero-banner relative p-6 sm:p-8 lg:p-10 rounded-3xl border border-indigo-500/20 shadow-xl overflow-hidden">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between relative z-10">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-black uppercase tracking-wider text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-xs">
                <Layers3 size={13} /> Personal Workspace
              </span>
              <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                <BadgeInfo size={13} /> Manage Reports
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-slate-900 dark:text-white">
              My Published Reports
            </h1>
            <p className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300 font-medium">
              Track all lost and found item reports you have published across campus. Edit details, verify AI match updates, or remove posts when returned.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/lost-items/new"
              className="dash-btn-primary py-2.5 px-5 text-xs font-bold inline-flex items-center gap-1.5 shadow-md"
              style={{ background: 'linear-gradient(135deg, #f43f5e, #e11d48)' }}
            >
              <Plus size={15} /> <span>Report Lost</span>
            </Link>
            <Link
              to="/found-items/new"
              className="dash-btn-primary py-2.5 px-5 text-xs font-bold inline-flex items-center gap-1.5 shadow-md"
              style={{ background: 'linear-gradient(135deg, #10b981, #059669)' }}
            >
              <Plus size={15} /> <span>Report Found</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Segmented Glass Tabs */}
      <div className="glass-panel p-1.5 flex gap-1.5 max-w-md rounded-2xl border border-slate-200/60 dark:border-slate-800">
        <button
          onClick={() => setActiveTab('lost')}
          className={`flex-1 flex items-center justify-center gap-2 rounded-xl py-2.5 px-4 text-xs font-bold transition ${
            activeTab === 'lost'
              ? 'bg-gradient-to-r from-rose-500 to-pink-600 text-white shadow-md'
              : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          <Search size={14} />
          <span>Lost Reports</span>
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${activeTab === 'lost' ? 'bg-white/20 text-white' : 'bg-slate-200/70 dark:bg-slate-700'}`}>
            <AnimatedNumber value={lostItems.length} />
          </span>
        </button>
        <button
          onClick={() => setActiveTab('found')}
          className={`flex-1 flex items-center justify-center gap-2 rounded-xl py-2.5 px-4 text-xs font-bold transition ${
            activeTab === 'found'
              ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-md'
              : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          <PackageSearch size={14} />
          <span>Found Reports</span>
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${activeTab === 'found' ? 'bg-white/20 text-white' : 'bg-slate-200/70 dark:bg-slate-700'}`}>
            <AnimatedNumber value={foundItems.length} />
          </span>
        </button>
      </div>

      {/* Main Reports Grid with Staggered Entrance */}
      {loading ? (
        <GridSkeleton count={6} />
      ) : activeTab === 'lost' ? (
        lostItems.length === 0 ? (
          <div className="glass-panel p-10 text-center rounded-3xl space-y-4">
            <div className="flex justify-center pb-1">
              <LostItemAnimatedVisual size="sm" />
            </div>
            <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
              No lost item reports yet
            </p>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Create a lost item report to begin receiving real-time campus AI matches and alerts.
            </p>
            <div>
              <Link to="/lost-items/new" className="dash-btn-primary py-2 px-5 text-xs font-bold inline-flex items-center gap-1.5 shadow-md">
                <Plus size={14} /> <span>Report Lost</span>
              </Link>
            </div>
          </div>
        ) : (
          <StaggerContainer staggerDelay={0.05} className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {lostItems.map((item) => (
              <StaggerItem key={item._id}>
                <ItemCard
                  item={item}
                  type="lost"
                  isOwner={true}
                  onDelete={handleDeleteLost}
                />
              </StaggerItem>
            ))}
          </StaggerContainer>
        )
      ) : foundItems.length === 0 ? (
        <div className="glass-panel p-10 text-center rounded-3xl space-y-4">
          <div className="flex justify-center pb-1">
            <FoundItemAnimatedVisual size="sm" />
          </div>
          <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
            No found item reports yet
          </p>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Log any found item report to help return lost possessions to campus members.
          </p>
          <div>
            <Link
              to="/found-items/new"
              className="dash-btn-primary py-2 px-5 text-xs font-bold inline-flex items-center gap-1.5 shadow-md"
              style={{ background: 'linear-gradient(135deg, #10b981, #059669)' }}
            >
              <Plus size={14} /> <span>Report Found</span>
            </Link>
          </div>
        </div>
      ) : (
        <StaggerContainer staggerDelay={0.05} className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {foundItems.map((item) => (
            <StaggerItem key={item._id}>
              <ItemCard
                item={item}
                type="found"
                isOwner={true}
                onDelete={handleDeleteFound}
              />
            </StaggerItem>
          ))}
        </StaggerContainer>
      )}
    </PageTransition>
  );
}
