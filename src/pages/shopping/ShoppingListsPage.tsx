import { format } from 'date-fns'
import { sv } from 'date-fns/locale'
import { Link } from 'react-router'
import PageHeader from '../../components/PageHeader.tsx'
import { Bone, Handoff, TextBone } from '../../components/Skeleton.tsx'
import { EmptyState, ErrorText, IconTile } from '../../components/ui.tsx'
import { useShoppingLists } from '../../data/shopping.ts'
import { errorMessage } from '../../lib/errors.ts'

// All shopping lists, newest first.
export default function ShoppingListsPage() {
  const { data: lists, isLoading, error } = useShoppingLists()

  return (
    <>
      <PageHeader title="Inköp" />
      <ErrorText>{error && errorMessage(error)}</ErrorText>

      <Handoff loading={isLoading} skeleton={<ListsSkeleton />}>
        {lists && lists.length === 0 && (
          <EmptyState icon="cart">
            <p>Inga inköpslistor ännu.</p>
            <p className="mt-1 text-sm">
              Planera veckans middagar under{' '}
              <Link to="/veckoplan" className="font-semibold text-sage">
                Veckoplan
              </Link>{' '}
              och tryck på "Skapa inköpslista".
            </p>
          </EmptyState>
        )}

        <ul className="flex flex-col gap-2.5">
          {lists?.map((list) => {
            const total = list.shopping_list_items.length
            const done = list.shopping_list_items.filter((i) => i.checked).length
            return (
              <li key={list.id}>
                <Link to={`/inkop/${list.id}`} className="flex items-center gap-3.5 rounded-3xl bg-white p-4 shadow-card">
                  <IconTile name={total > 0 && done === total ? 'check' : 'cart'} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{list.title}</span>
                    <span className="block text-sm text-muted">
                      Skapad {format(new Date(list.created_at), 'd MMM HH:mm', { locale: sv })}
                    </span>
                  </span>
                  <span className="text-[15px] text-muted">
                    {done}/{total}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      </Handoff>
    </>
  )
}

function ListsSkeleton() {
  return (
    <div className="flex flex-col gap-2.5">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="flex items-center gap-3.5 rounded-3xl bg-white p-4 shadow-card">
          <Bone className="h-11 w-11 rounded-2xl" />
          <span className="flex-1">
            <span className="block">
              <TextBone className="w-44" />
            </span>
            <span className="block text-sm">
              <TextBone className="w-32" />
            </span>
          </span>
          <TextBone className="w-9" />
        </div>
      ))}
    </div>
  )
}
