import { MapPin, Plus, Tag } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useServices } from '../../services/ServicesContext';
import type { CategoryRecord, LocationRecord, LocationScope } from '../../types';
import { formatCategoryDisplay } from '../../utils/normalize';

export function MetadataManagerPanel({
  categories,
  locations,
}: {
  categories: CategoryRecord[];
  locations: LocationRecord[];
}) {
  const { inventory } = useServices();
  const [newCategory, setNewCategory] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [newLocationScope, setNewLocationScope] = useState<LocationScope>('primary');
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!newCategory.trim()) return;
    const added = await inventory.addCategory(newCategory);
    setNewCategory('');
    setFeedback(`Category "${added.name}" ready.`);
  };

  const handleAddLocation = async (e: FormEvent) => {
    e.preventDefault();
    if (!newLocation.trim()) return;
    const added = await inventory.addLocation(newLocation, newLocationScope);
    setNewLocation('');
    setFeedback(`Location "${added.name}" ready.`);
  };

  return (
    <div className="rounded-2xl border border-[#E5E1D8] bg-[#FFFFFF] p-5 space-y-5">
      <div>
        <h3 className="text-base font-semibold text-[#1F2923]">
          Categories & Storage Locations
        </h3>
        <p className="mt-1 text-xs text-[#5C665F]">
          Existing Excel categories are preserved without renaming. Add custom categories or
          locations below.
        </p>
      </div>

      {feedback && (
        <div className="rounded-xl bg-[#E8F0EB] px-3 py-2 text-xs font-medium text-[#3D6B52]">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="space-y-3">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[#5C665F] flex items-center gap-1.5">
            <Tag className="h-3.5 w-3.5 text-[#3D6B52]" />
            Categories ({categories.length})
          </h4>
          <form onSubmit={handleAddCategory} className="flex gap-2">
            <input
              type="text"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              placeholder="New category name"
              className="flex-1 rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-[#3D6B52] px-3 py-2 text-xs font-medium text-white cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </form>
          <div className="flex flex-wrap gap-1.5">
            {categories.map((c) => (
              <span
                key={c.id}
                className="rounded-full border border-[#E5E1D8] bg-[#F7F5F0] px-2.5 py-1 text-xs text-[#1F2923]"
              >
                {formatCategoryDisplay(c.name)}
              </span>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[#5C665F] flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-[#3D6B52]" />
            Storage Locations ({locations.length})
          </h4>
          <form onSubmit={handleAddLocation} className="flex flex-wrap gap-2">
            <input
              type="text"
              value={newLocation}
              onChange={(e) => setNewLocation(e.target.value)}
              placeholder="New storage location"
              className="flex-1 min-w-[140px] rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-3 py-2 text-xs"
            />
            <select
              value={newLocationScope}
              onChange={(e) => setNewLocationScope(e.target.value as LocationScope)}
              className="rounded-xl border border-[#E5E1D8] bg-[#F7F5F0] px-2.5 py-2 text-xs"
            >
              <option value="primary">Primary</option>
              <option value="secondary">Secondary</option>
              <option value="both">Both</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-[#3D6B52] px-3 py-2 text-xs font-medium text-white cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </form>
          <div className="flex flex-wrap gap-1.5">
            {locations.map((l) => (
              <span
                key={l.id}
                className="rounded-full border border-[#E5E1D8] bg-[#F7F5F0] px-2.5 py-1 text-xs text-[#1F2923]"
              >
                {l.name}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
