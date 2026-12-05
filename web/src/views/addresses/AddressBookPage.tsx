import { useState } from 'react'
import {
  ADDRESS_LIMIT,
  createAddress,
  deleteAddress,
  getAddresses,
  setDefaultAddress,
  updateAddress,
  type Address,
  type AddressInput,
} from '@/api/addresses'
import { errorMessage } from '@/api/errors'
import { ActionButton } from '@/components/common/ActionButton'
import { PageState } from '@/components/common/PageState'
import { SectionHeader } from '@/components/common/SectionHeader'
import { useResource } from '@/hooks/useResource'
import { AddressForm } from './AddressForm'

type FormState = { kind: 'idle' } | { kind: 'create' } | { kind: 'edit'; address: Address }

function toInput(address: Address): AddressInput {
  return {
    receiver: address.receiver,
    phone: address.phone,
    province: address.province,
    city: address.city,
    district: address.district,
    detail: address.detail,
  }
}

export default function AddressBookPage() {
  const addresses = useResource((signal) => getAddresses(signal), [])
  const [form, setForm] = useState<FormState>({ kind: 'idle' })
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [pendingId, setPendingId] = useState<number | null>(null)

  const items = addresses.state.status === 'ready' ? addresses.state.data : []
  const atLimit = items.length >= ADDRESS_LIMIT

  function openCreate() {
    setSubmitError(null)
    setForm({ kind: 'create' })
  }

  function openEdit(address: Address) {
    setSubmitError(null)
    setForm({ kind: 'edit', address })
  }

  function closeForm() {
    if (submitting) return
    setSubmitError(null)
    setForm({ kind: 'idle' })
  }

  async function submitForm(input: AddressInput) {
    if (submitting) return
    setSubmitting(true)
    setSubmitError(null)
    try {
      if (form.kind === 'edit') await updateAddress(form.address.id, input)
      else await createAddress(input)
      setForm({ kind: 'idle' })
      addresses.reload()
    } catch (error) {
      setSubmitError(errorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  async function removeAddress(address: Address) {
    if (pendingId !== null) return
    setPendingId(address.id)
    setActionError(null)
    try {
      await deleteAddress(address.id)
      if (form.kind === 'edit' && form.address.id === address.id) setForm({ kind: 'idle' })
      addresses.reload()
    } catch (error) {
      setActionError(errorMessage(error))
    } finally {
      setPendingId(null)
    }
  }

  async function makeDefault(address: Address) {
    if (pendingId !== null) return
    setPendingId(address.id)
    setActionError(null)
    try {
      await setDefaultAddress(address.id)
      addresses.reload()
    } catch (error) {
      setActionError(errorMessage(error))
    } finally {
      setPendingId(null)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <SectionHeader
        as="h1"
        title="收货地址"
        right={
          addresses.state.status === 'ready' ? (
            <div className="flex items-center gap-4">
              {items.length > 0 && (
                <span className="text-[13px] font-medium tabular-nums text-[#c4cac6]">
                  共 {items.length} 条
                </span>
              )}
              {form.kind === 'idle' && items.length > 0 && (
                <ActionButton intent="primary" onClick={openCreate} disabled={atLimit}>
                  新增收货地址
                </ActionButton>
              )}
            </div>
          ) : null
        }
      />

      <p className="text-[13px] text-[#c4cac6]">收货地址用于实体周边配送，最多保存 10 条。</p>

      {atLimit && (
        <p role="status" className="text-[13px] text-accent">
          地址已达上限（最多保存 10 条收货地址），如需新增请先删除一条。
        </p>
      )}

      {actionError !== null && (
        <div
          role="alert"
          className="flex items-center justify-between gap-4 border border-danger/40 bg-ink-900 px-4 py-2 text-[13px] text-danger"
        >
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-[12px] text-muted transition-colors hover:text-foreground"
          >
            关闭
          </button>
        </div>
      )}

      {form.kind !== 'idle' && (
        <AddressForm
          key={form.kind === 'edit' ? `edit-${form.address.id}` : 'create'}
          mode={form.kind}
          initial={form.kind === 'edit' ? toInput(form.address) : undefined}
          submitting={submitting}
          submitError={submitError}
          onSubmit={(input) => void submitForm(input)}
          onCancel={closeForm}
        />
      )}

      {addresses.state.status === 'loading' && <PageState variant="loading" />}
      {addresses.state.status === 'error' && (
        <PageState
          variant="error"
          message={addresses.state.message}
          onRetry={addresses.reload}
        />
      )}

      {addresses.state.status === 'ready' && items.length === 0 && (
        <div className="flex flex-col items-center gap-3 rounded-[2px] border border-line bg-ink-900 px-4 py-12 text-center">
          <p className="text-[15px] font-medium text-foreground">还没有收货地址</p>
          <p className="text-[13px] text-muted">下单前可以先添加一条收货地址。</p>
          {form.kind === 'idle' && (
            <ActionButton intent="primary" onClick={openCreate}>
              新增收货地址
            </ActionButton>
          )}
        </div>
      )}

      {addresses.state.status === 'ready' && items.length > 0 && (
        <ul aria-label="收货地址列表" className="flex flex-col border-t border-line">
          {items.map((address) => (
            <li
              key={address.id}
              className="flex flex-col gap-3 border-b border-line py-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[15px] font-medium text-foreground">{address.receiver}</span>
                  <span className="font-mono text-[13px] text-muted">{address.phone}</span>
                  {address.isDefault && (
                    <span className="rounded-[2px] border border-accent/60 px-1.5 py-0.5 text-[12px] font-medium text-accent">
                      默认
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[13px] leading-5 text-[#c4cac6]">
                  {address.province}
                  {address.city}
                  {address.district}
                  {address.detail}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-4">
                {!address.isDefault && (
                  <ActionButton
                    intent="link"
                    disabled={pendingId !== null}
                    onClick={() => void makeDefault(address)}
                  >
                    设为默认
                  </ActionButton>
                )}
                <ActionButton
                  intent="link"
                  disabled={pendingId !== null}
                  onClick={() => openEdit(address)}
                >
                  编辑
                </ActionButton>
                <ActionButton
                  intent="link"
                  disabled={pendingId !== null}
                  onClick={() => void removeAddress(address)}
                >
                  {pendingId === address.id ? '删除中…' : '删除'}
                </ActionButton>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
