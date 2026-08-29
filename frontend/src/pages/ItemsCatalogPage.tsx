import { useState, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, PackageSearch, Layers } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { motion } from 'framer-motion';
import { foundItemsApi, lostItemsApi, type LostItemType, type FoundItemType } from '../lib/api';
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

const CATEGORIES = ['All', 'Electronics', 'Wallets', 'Keys', 'IDs/Documents', 'Clothing', 'Books', 'Accessories', 'Other'];

type ItemsCatalogPageProps = {
  type: 'lost' | 'found';
};

export default function ItemsCatalogPage({ type }: ItemsCatalogPageProps) {
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [category, setCategory] = useState(searchParams.get('category') || 'All');
  const [sort, setSort] = useState('newest');

  const isLost = type === 'lost';

  const { data: items = [], isLoading } = useQuery<Array<LostItemType | FoundItemType>>({
    queryKey: ['items', type, search, category, sort],
    queryFn: async () => {
      const params: Record<string, any> = {};
      if (search.trim()) params.search = search.trim();
      if (category !== 'All') params.category = category;
      if (sort) params.sort = sort;

      const res = isLost ? await lostItemsApi.getAll(params) : await foundItemsApi.getAll(params);
      return res.data.items || [];
    },
    staleTime: 0,
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return isLost ? lostItemsApi.delete(id) : foundItemsApi.delete(id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['items'] });
      toast.success('Item deleted successfully.');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to delete item.');
    },
  });

  const handleDelete = (id: string) => {
    if (window.confirm('Are you sure you want to delete this report?')) {
      deleteMutation.mutate(id);
    }
  };

  const reportCount = useMemo(() => items.length, [items.length]);

  return (
    <PageTransition className="space-y-6 py-2 pb-24 max-w-7xl mx-auto">
      {/* 1. Modern Glass Hero Banner with 3D Discovery Visual */}
      <div className="glass-hero-banner relative p-6 sm:p-8 lg:p-10 overflow-hidden rounded-3xl border border-indigo-500/20 shadow-xl">
        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-3 max-w-2xl">
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="flex items-center gap-2"
            >
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-black uppercase tracking-wider text-white shadow-xs"
                style={{
                  background: isLost
                    ? 'linear-gradient(135deg, #f43f5e, #e11d48)'
                    : 'linear-gradient(135deg, #10b981, #059669)',
                }}
              >
                {isLost ? <Search size={12} /> : <PackageSearch size={12} />}
                {isLost ? 'Lost Items Catalog' : 'Found Items Catalog'}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                AI Discovery Portal
              </span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 10, filter: 'blur(4px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-slate-900 dark:text-white"
            >
              {isLost ? 'Reported Lost Items' : 'Reported Found Items'}
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.2 }}
              className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300 font-medium"
            >
              {isLost
                ? 'Browse items reported lost across campus. Search by keyword, filter by category, or review match confidence scores.'
                : 'Browse items found by campus community members. Search here to locate and reclaim your missing belongings.'}
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.3 }}
              className="pt-1"
            >
              <Link
                to={isLost ? '/lost-items/new' : '/found-items/new'}
                className="dash-btn-primary inline-flex items-center gap-2 py-2.5 px-5 text-xs sm:text-sm font-bold shadow-md hover:scale-102 active:scale-98 transition-transform"
              >
                <Plus size={15} />
                <span>{isLost ? 'Report Lost Item' : 'Report Found Item'}</span>
              </Link>
            </motion.div>
          </div>

          {/* Right Discovery Visual */}
          <div className="hidden sm:block shrink-0">
            {isLost ? (
              <LostItemAnimatedVisual size="md" />
            ) : (
              <FoundItemAnimatedVisual size="md" />
            )}
          </div>
        </div>
      </div>

      {/* 2. Glass Stat KPIs */}
      <div className="grid gap-3 grid-cols-1 sm:grid-cols-3">
        <motion.div
          whileHover={{ y: -2 }}
          className="glass-stat-card p-4 sm:p-5 flex items-center justify-between rounded-2xl border border-slate-200/60 dark:border-slate-800"
        >
          <div>
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
              Total {isLost ? 'Lost Reports' : 'Found Reports'}
            </p>
            <p className="mt-1 text-2xl sm:text-3xl font-black text-slate-900 dark:text-slate-100">
              <AnimatedNumber value={reportCount} />
            </p>
          </div>
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-xs"
            style={{
              background: isLost
                ? 'linear-gradient(135deg, #f43f5e, #e11d48)'
                : 'linear-gradient(135deg, #10b981, #059669)',
            }}
          >
            {isLost ? <Search size={20} /> : <PackageSearch size={20} />}
          </div>
        </motion.div>

        <motion.div
          whileHover={{ y: -2 }}
          className="glass-stat-card p-4 sm:p-5 flex items-center justify-between rounded-2xl border border-slate-200/60 dark:border-slate-800"
        >
          <div>
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Selected Category</p>
            <p className="mt-1 text-base sm:text-lg font-black text-slate-800 dark:text-slate-100 truncate max-w-[180px]">
              {category}
            </p>
          </div>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold shadow-xs">
            <Layers size={20} />
          </div>
        </motion.div>

        <motion.div
          whileHover={{ y: -2 }}
          className="glass-stat-card p-4 sm:p-5 flex items-center justify-between rounded-2xl border border-slate-200/60 dark:border-slate-800"
        >
          <div>
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">AI Matching Engine</p>
            <p className="mt-1 text-sm font-black text-emerald-600 dark:text-emerald-400">Live Active</p>
            <p className="text-[10.5px] text-slate-400 font-medium">Multimodal verification</p>
          </div>
          <span className="relative flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500" />
          </span>
        </motion.div>
      </div>

      {/* 3. Search, Filter & Categories */}
      <div className="glass-panel p-4 sm:p-5 space-y-4 rounded-3xl border border-slate-200/60 dark:border-slate-800">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder={`Search ${isLost ? 'lost' : 'found'} items by title, location, brand...`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="dash-input pl-10 pr-4 py-2.5 text-xs sm:text-sm w-full rounded-2xl"
            />
          </div>

          <div className="flex items-center gap-2.5">
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="dash-input py-2 px-3 text-xs rounded-xl font-medium"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
            </select>
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {CATEGORIES.map((cat) => {
            const isSelected = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
                  isSelected
                    ? 'bg-indigo-600 text-white shadow-xs scale-102'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Items Grid with Staggered Entrance */}
      {isLoading ? (
        <GridSkeleton count={6} />
      ) : items.length === 0 ? (
        <div className="glass-panel p-10 text-center rounded-3xl space-y-4">
          {isLost ? (
            <div className="flex justify-center pb-1">
              <LostItemAnimatedVisual size="sm" />
            </div>
          ) : (
            <div className="flex justify-center pb-1">
              <FoundItemAnimatedVisual size="sm" />
            </div>
          )}
          <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
            No {isLost ? 'lost' : 'found'} items matching your criteria
          </p>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Try adjusting your search terms or category filter to discover reports.
          </p>
        </div>
      ) : (
        <StaggerContainer
          staggerDelay={0.06}
          className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3"
        >
          {items.map((item) => (
            <StaggerItem key={item._id}>
              <ItemCard
                item={item}
                type={type}
                onDelete={handleDelete}
              />
            </StaggerItem>
          ))}
        </StaggerContainer>
      )}
    </PageTransition>
  );
}
