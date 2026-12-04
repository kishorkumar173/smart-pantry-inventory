'use client';

import { useEffect, useState } from 'react';
import { Check, ChefHat, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import { AuthGate } from '@/components/AuthGate';
import {
  apiFetch,
  getActiveHouseholdId,
  getToken,
  setActiveHouseholdId,
  UNITS,
} from '@/lib/api';

export default function RecipesPage() {
  const [authed, setAuthed] = useState(true);
  const [recipes, setRecipes] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [servings, setServings] = useState('2');
  const [stepsMd, setStepsMd] = useState('');
  const [ingredients, setIngredients] = useState<any[]>([
    { itemId: '', name: '', qty: 1, unit: 'PIECE' },
  ]);
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);

  async function resolveValidHouseholdId(): Promise<string | null> {
    let hh = getActiveHouseholdId();
    if (!hh) {
      const households = await apiFetch<any[]>('/households');
      if (households[0]?.id) {
        hh = households[0].id;
        setActiveHouseholdId(hh!);
      }
    }
    return hh;
  }

  async function load() {
    if (!getToken()) {
      setAuthed(false);
      return;
    }
    setAuthed(true);
    setError(null);

    let hh = await resolveValidHouseholdId();
    const fetchWithHh = async (targetHh: string | null) => {
      const q = targetHh ? `?householdId=${targetHh}` : '';
      return Promise.all([
        apiFetch<any[]>(`/recipes${q}`, { cacheKey: `recipes:${targetHh || 'default'}` }),
        apiFetch<any[]>(`/inventory/items${q}`, { cacheKey: `items:${targetHh || 'default'}` }),
      ]);
    };

    try {
      const [recRes, itemsRes] = await fetchWithHh(hh);
      setRecipes(recRes);
      setItems(itemsRes);
    } catch (err) {
      // Recover automatically if localStorage has a stale householdId from an earlier DB
      if (/access to this household/i.test((err as Error).message)) {
        const households = await apiFetch<any[]>('/households');
        if (households[0]?.id) {
          hh = households[0].id;
          setActiveHouseholdId(hh!);
          const [recRes, itemsRes] = await fetchWithHh(hh);
          setRecipes(recRes);
          setItems(itemsRes);
          return;
        }
      }
      setError((err as Error).message);
    }
  }

  useEffect(() => {
    load().catch((err) => setError((err as Error).message));
  }, []);

  async function addMissing(recipeId: string, includeInStock = false) {
    setAddingId(recipeId);
    setError(null);
    try {
      const res = await apiFetch<any>(`/recipes/${recipeId}/add-to-list`, {
        method: 'POST',
        body: JSON.stringify({ includeInStock }),
      });
      setBanner(
        res.addedCount > 0
          ? `Added ${res.addedCount} ingredient(s) from "${res.recipeTitle}" to your Grocery List (${res.skippedInStock.length} already in pantry).`
          : `All ingredients for "${res.recipeTitle}" are already in stock in your pantry!`,
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setAddingId(null);
    }
  }

  async function createRecipe(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Please enter a recipe title.');
      return;
    }

    const validIngredients = ingredients
      .filter((i) => i.name && i.name.trim())
      .map((i) => ({
        itemId: i.itemId || undefined,
        name: i.name.trim(),
        qty: Math.max(0.01, Number(i.qty) || 1),
        unit: i.unit || 'PIECE',
      }));

    if (validIngredients.length === 0) {
      setError('Please add at least one ingredient name.');
      return;
    }

    setSaving(true);
    try {
      const hh = await resolveValidHouseholdId();
      const created = await apiFetch<any>('/recipes', {
        method: 'POST',
        body: JSON.stringify({
          householdId: hh || undefined,
          title: title.trim(),
          servings: Math.max(1, Math.round(Number(servings) || 2)),
          stepsMd: stepsMd.trim(),
          ingredients: validIngredients,
        }),
      });
      setRecipes((prev) => [created, ...prev]);
      setShowCreate(false);
      setTitle('');
      setServings('2');
      setStepsMd('');
      setIngredients([{ itemId: '', name: '', qty: 1, unit: 'PIECE' }]);
      setBanner(`Recipe "${created.title}" added!`);
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteRecipe(id: string) {
    setError(null);
    try {
      await apiFetch(`/recipes/${id}`, { method: 'DELETE' });
      setRecipes((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (!authed) return <AuthGate onSuccess={load} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Recipes &amp; Auto-List</h1>
          <p className="text-sm text-slate-500">
            Compare recipe ingredients against live pantry stock and push only what is missing.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setShowCreate(!showCreate);
          }}
          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 self-start"
        >
          <Plus className="w-4 h-4" /> New Recipe
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs flex justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="font-semibold">Close</button>
        </div>
      )}

      {banner && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex justify-between">
          <span>{banner}</span>
          <button onClick={() => setBanner(null)} className="font-semibold">Close</button>
        </div>
      )}

      {showCreate && (
        <form onSubmit={createRecipe} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="grid sm:grid-cols-4 gap-3">
            <input
              required
              placeholder="Recipe Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm sm:col-span-3"
            />
            <input
              type="number"
              min="1"
              step="1"
              value={servings}
              onChange={(e) => setServings(e.target.value)}
              placeholder="Servings"
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <textarea
            rows={3}
            placeholder="Cooking steps (optional)..."
            value={stepsMd}
            onChange={(e) => setStepsMd(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
          />

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-600">Ingredients</div>
            {ingredients.map((ing, idx) => (
              <div key={idx} className="grid sm:grid-cols-12 gap-2">
                <select
                  value={ing.itemId}
                  onChange={(e) => {
                    const next = [...ingredients];
                    const found = items.find((it) => it.id === e.target.value);
                    next[idx] = {
                      ...next[idx],
                      itemId: e.target.value,
                      name: found ? found.name : next[idx].name,
                      unit: found ? found.defaultUnit : next[idx].unit,
                    };
                    setIngredients(next);
                  }}
                  className="sm:col-span-4 px-2.5 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50"
                >
                  <option value="">-- Custom ingredient --</option>
                  {items.map((it) => (
                    <option key={it.id} value={it.id}>{it.name}</option>
                  ))}
                </select>
                <input
                  placeholder="Ingredient Name"
                  value={ing.name}
                  onChange={(e) => {
                    const next = [...ingredients];
                    next[idx] = { ...next[idx], name: e.target.value };
                    setIngredients(next);
                  }}
                  className="sm:col-span-4 px-2.5 py-2 rounded-xl border border-slate-200 text-xs"
                />
                <input
                  type="number"
                  step="0.1"
                  min="0.01"
                  value={ing.qty}
                  onChange={(e) => {
                    const next = [...ingredients];
                    next[idx] = { ...next[idx], qty: e.target.value };
                    setIngredients(next);
                  }}
                  className="sm:col-span-2 px-2.5 py-2 rounded-xl border border-slate-200 text-xs"
                />
                <select
                  value={ing.unit}
                  onChange={(e) => {
                    const next = [...ingredients];
                    next[idx] = { ...next[idx], unit: e.target.value };
                    setIngredients(next);
                  }}
                  className="sm:col-span-2 px-2.5 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                >
                  {UNITS.map((u) => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                setIngredients([...ingredients, { itemId: '', name: '', qty: 1, unit: 'PIECE' }])
              }
              className="text-xs font-medium text-emerald-700 hover:underline"
            >
              + Add another ingredient
            </button>
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Recipe'}
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-xs font-medium"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="grid md:grid-cols-2 gap-5">
        {recipes.map((r) => (
          <div key={r.id} className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ChefHat className="w-5 h-5 text-emerald-600" />
                  <div>
                    <h2 className="font-bold text-slate-900">{r.title}</h2>
                    <div className="text-xs text-slate-400">{r.servings} servings</div>
                  </div>
                </div>
                <button
                  onClick={() => deleteRecipe(r.id)}
                  className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-4 space-y-1.5">
                {(r.ingredients || []).map((ing: any) => {
                  const stock = ing.item?.inventory
                    ? ing.item.inventory.reduce((a: number, l: any) => a + Math.max(0, l.qty - l.consumedQty), 0)
                    : 0;
                  const enough = stock >= ing.qty;
                  return (
                    <div key={ing.id} className="flex items-center justify-between text-xs py-1 border-b border-slate-50">
                      <span className="text-slate-700">
                        {ing.name} — <span className="font-semibold">{ing.qty} {ing.unit}</span>
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          enough ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {enough && <Check className="w-3 h-3" />}
                        {enough ? 'In Stock' : `Have ${stock.toFixed(1)}`}
                      </span>
                    </div>
                  );
                })}
              </div>

              {r.stepsMd && (
                <p className="mt-3 text-xs text-slate-600 whitespace-pre-line">{r.stepsMd}</p>
              )}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={addingId === r.id}
                onClick={() => addMissing(r.id, false)}
                className="flex-1 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                {addingId === r.id ? 'Adding...' : 'Add Missing Ingredients'}
              </button>
              <button
                type="button"
                disabled={addingId === r.id}
                onClick={() => addMissing(r.id, true)}
                title="Add all recipe ingredients even if already in pantry"
                className="px-3 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium disabled:opacity-50"
              >
                Add All
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
