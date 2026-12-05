import { useEffect, useId } from 'react'
import { getAddresses } from '@/api/addresses'
import { ActionButton } from '@/components/common/ActionButton'
import { PageState } from '@/components/common/PageState'
import { useResource } from '@/hooks/useResource'
import { cn } from '@/lib/utils'

interface AddressSelectorProps {
  readonly value: number | null
  readonly onChange: (addressId: number) => void
  readonly onCreateNew?: () => void
}

export function AddressSelector({ value, onChange, onCreateNew }: AddressSelectorProps) {
  const addresses = useResource((signal) => getAddresses(signal), [])
  const groupName = useId()

  const items = addresses.state.status === 'ready' ? addresses.state.data : []
  const defaultAddress = items.find((address) => address.isDefault)

  useEffect(() => {
    if (value === null && defaultAddress !== undefined) onChange(defaultAddress.id)
  }, [value, defaultAddress, onChange])

  if (addresses.state.status === 'loading') {
    return <PageState variant="loading" />
  }

  if (addresses.state.status === 'error') {
    return (
      <PageState variant="error" message={addresses.state.message} onRetry={addresses.reload} />
    )
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-[2px] border border-line bg-ink-900 px-4 py-4">
        <p className="text-[13px] text-muted">还没有收货地址</p>
        {onCreateNew !== undefined && (
          <ActionButton intent="secondary" onClick={onCreateNew}>
            新增收货地址
          </ActionButton>
        )}
      </div>
    )
  }

  return (
    <fieldset className="flex flex-col gap-2.5">
      <legend className="mb-1 text-[13px] font-medium text-foreground">收货地址</legend>
      {items.map((address) => {
        const selected = value === address.id
        return (
          <label
            key={address.id}
            className={cn(
              'flex cursor-pointer items-start gap-3 rounded-[2px] border px-3.5 py-3 transition-colors',
              selected
                ? 'border-accent bg-accent/[0.06]'
                : 'border-line bg-ink-950 hover:border-[#3c4640]',
            )}
          >
            <input
              type="radio"
              name={groupName}
              value={address.id}
              checked={selected}
              onChange={() => onChange(address.id)}
              className="mt-0.5 accent-accent"
            />
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-[14px] font-medium text-foreground">{address.receiver}</span>
                <span className="font-mono text-[13px] text-muted">{address.phone}</span>
                {address.isDefault && (
                  <span className="rounded-[2px] border border-accent/60 px-1.5 py-0.5 text-[12px] font-medium text-accent">
                    默认
                  </span>
                )}
              </span>
              <span className="text-[13px] leading-5 text-[#c4cac6]">
                {address.province}
                {address.city}
                {address.district}
                {address.detail}
              </span>
            </span>
          </label>
        )
      })}
    </fieldset>
  )
}
