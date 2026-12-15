import { useState } from "react";
import { ChevronDown, Store } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";

export { WeekScheduleGrid } from "@/components/schedules/ScheduleGrid";

type Shop = { id: string; name: string };
type FilterProps = { shops: Shop[]; value: string[]; onChange: (ids: string[]) => void };

export function ShopMultiSelect({ shops, value, onChange }: FilterProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<string[]>([]);
  const selected = shops.filter((s) => !value.length || value.includes(s.id));
  const matches = shops.filter((s) => s.name.includes(query.trim()));
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setQuery("");
          setDraft(selected.map((s) => s.id));
        }
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="outline" className="pd-shop-trigger">
          <Store size={16} />
          门店范围 <strong>{selected.length} 家</strong>
          <ChevronDown size={16} />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="pd-shop-menu" aria-label="选择门店范围">
        <input
          type="search"
          placeholder="搜索门店"
          aria-label="搜索门店"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <label>
          <input
            type="checkbox"
            checked={draft.length === shops.length && !!shops.length}
            onChange={(e) => setDraft(e.target.checked ? shops.map((s) => s.id) : [])}
          />
          全部门店
        </label>
        <div className="max-h-64 overflow-auto">
          {matches.map((s) => (
            <label key={s.id}>
              <input
                type="checkbox"
                checked={draft.includes(s.id)}
                onChange={(e) =>
                  setDraft(e.target.checked ? [...draft, s.id] : draft.filter((id) => id !== s.id))
                }
              />
              {s.name}
            </label>
          ))}
          {!matches.length && <p className="pd-muted">没有匹配的门店</p>}
        </div>
        <div className="flex justify-end gap-2 pt-3">
          <Button variant="outline" onClick={() => setOpen(false)}>
            取消
          </Button>
          <Button
            disabled={!draft.length}
            onClick={() => {
              onChange(draft.length === shops.length ? [] : draft);
              setOpen(false);
            }}
          >
            应用
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
