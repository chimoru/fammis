import { format } from 'date-fns'
import { sv } from 'date-fns/locale'
import { Link } from 'react-router'
import PageHeader from '../../components/PageHeader.tsx'
import { Card, ErrorText } from '../../components/ui.tsx'
import { useShoppingLists } from '../../data/shopping.ts'
import { errorMessage } from '../../lib/errors.ts'

// All shopping lists, newest first.
export default function ShoppingListsPage() {
  const { data: lists, isLoading, error } = useShoppingLists()

  return (
    <>
      <PageHeader title="Inköp" />
      {isLoading && <p className="text-slate-500">Laddar …</p>}
      <ErrorText>{error && errorMessage(error)}</ErrorText>

      {lists && lists.length === 0 && (
        <Card className="py-10 text-center text-slate-500">
          <div className="text-4xl" aria-hidden>
            🛒
          </div>
          <p className="mt-2">Inga inköpslistor ännu.</p>
          <p className="mt-1 text-sm">
            Planera veckans middagar under{' '}
            <Link to="/veckoplan" className="text-teal-700 underline">
              Veckoplan
            </Link>{' '}
            och tryck på "Skapa inköpslista".
          </p>
        </Card>
      )}

      <ul className="flex flex-col gap-2">
        {lists?.map((list) => {
          const total = list.shopping_list_items.length
          const done = list.shopping_list_items.filter((i) => i.checked).length
          return (
            <li key={list.id}>
              <Link to={`/inkop/${list.id}`} className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm">
                <span className="flex-1">
                  <span className="block font-medium text-slate-900">{list.title}</span>
                  <span className="block text-sm text-slate-500">
                    Skapad {format(new Date(list.created_at), 'd MMM HH:mm', { locale: sv })}
                  </span>
                </span>
                <span className={`text-sm ${total > 0 && done === total ? 'text-teal-700' : 'text-slate-600'}`}>
                  {done}/{total}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </>
  )
}
