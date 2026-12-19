import { useLedger } from '../services/navigation';
import { budgetView, entryView, recordsView, view } from '../services/summary';
import { Analysis } from './Analysis';
import { BudgetsHub } from './BudgetsHub';
import { CategoriesHub } from './Categories3D';
import { Wallet } from './Wallet';

export function LedgerRows({ name }: { name: string }) {
  const { cache } = useLedger();
  switch (name) {
    case 'Analysis':
      return <Analysis s={view(cache)} />;
    case 'Accounts':
      return <Wallet s={recordsView(cache)} />;
    case 'Categories':
      return <CategoriesHub s={entryView(cache)} />;
    case 'Budgets':
      return <BudgetsHub s={budgetView(cache)} />;
    default:
      return null;
  }
}
