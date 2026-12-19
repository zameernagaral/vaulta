import { useLedger } from '../services/navigation';
import { view } from '../services/summary';
import { Analysis } from './Analysis';
import { BudgetsHub } from './BudgetsHub';
import { CategoriesHub } from './Categories3D';
import { Wallet } from './Wallet';

export function LedgerRows({ name }: { name: string }) {
  const s = view(useLedger().cache);
  switch (name) {
    case 'Analysis':
      return <Analysis s={s} />;
    case 'Accounts':
      return <Wallet s={s} />;
    case 'Categories':
      return <CategoriesHub s={s} />;
    case 'Budgets':
      return <BudgetsHub s={s} />;
    default:
      return null;
  }
}
