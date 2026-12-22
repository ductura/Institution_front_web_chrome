import { Select } from "@ductura/ui";
import { commentBankMessages as text } from "./messages.hr";
import { BANK_CATEGORIES, isBankCategory, type BankCategory, type BankCategoryFilter, type BankEntry } from "./model";

const options = BANK_CATEGORIES.map(value => ({ value, label: text.categories[value] }));
const filters = [{ value: "none", label: text.noCategory }, ...options];

export function CategoryField({ value, onChange, busy }: {
  value: BankCategory | null; onChange: (value: BankCategory | null) => void; busy: boolean;
}) {
  return <Select label={text.category} name="category" value={value ?? ""} placeholder={text.noCategory} options={options} busy={busy}
    onChange={({ currentTarget: { value } }) => onChange(isBankCategory(value) ? value : null)} />;
}

export function CategoryFilter({ value, onChange }: {
  value: BankCategoryFilter; onChange: (value: BankCategoryFilter) => void;
}) {
  return <Select label={text.categoryFilter} name="categoryFilter" value={value ?? ""} placeholder={text.allCategories} options={filters}
    onChange={({ currentTarget: { value } }) => onChange(value === "none" || isBankCategory(value) ? value : null)} />;
}

export function categorySuffix(entry: BankEntry) {
  if (entry.category === null || text.categories[entry.category] === entry.label) return "";
  return " / " + text.categories[entry.category];
}
