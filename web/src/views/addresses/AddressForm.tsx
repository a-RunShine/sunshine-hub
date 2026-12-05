import type { FormEvent } from 'react'
import type { AddressInput } from '@/api/addresses'
import { ActionButton } from '@/components/common/ActionButton'
import { FormField, TextField, fieldInputClassName } from '@/components/common/FormField'
import { useFormFields } from '@/lib/useFormFields'

type AddressFormValues = { [K in keyof AddressInput]: string }
type AddressFieldErrors = Record<keyof AddressFormValues, string | null>

const EMPTY_VALUES: AddressFormValues = {
  receiver: '',
  phone: '',
  province: '',
  city: '',
  district: '',
  detail: '',
}

function toValues(initial?: AddressInput): AddressFormValues {
  if (initial === undefined) return { ...EMPTY_VALUES }
  return {
    receiver: initial.receiver,
    phone: initial.phone,
    province: initial.province,
    city: initial.city,
    district: initial.district,
    detail: initial.detail,
  }
}

function validate(values: AddressFormValues): AddressFieldErrors {
  return {
    receiver: values.receiver.trim() === '' ? '请填写收货人' : null,
    phone: /^1[3-9]\d{9}$/.test(values.phone.trim()) ? null : '请填写 11 位手机号',
    province: values.province.trim() === '' ? '请填写省份' : null,
    city: values.city.trim() === '' ? '请填写城市' : null,
    district: values.district.trim() === '' ? '请填写区县' : null,
    detail: values.detail.trim() === '' ? '请填写详细地址' : null,
  }
}

interface AddressFormProps {
  readonly mode: 'create' | 'edit'
  readonly initial?: AddressInput
  readonly submitting: boolean
  readonly submitError: string | null
  readonly onSubmit: (input: AddressInput) => void
  readonly onCancel: () => void
}

export function AddressForm({
  mode,
  initial,
  submitting,
  submitError,
  onSubmit,
  onCancel,
}: AddressFormProps) {
  const { values, fieldErrors, setFieldErrors, updateField } = useFormFields(toValues(initial))
  const title = mode === 'create' ? '新增收货地址' : '编辑收货地址'

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return

    const errors = validate(values)
    setFieldErrors(errors)
    if (Object.values(errors).some((message) => message !== null)) return

    onSubmit({
      receiver: values.receiver.trim(),
      phone: values.phone.trim(),
      province: values.province.trim(),
      city: values.city.trim(),
      district: values.district.trim(),
      detail: values.detail.trim(),
    })
  }

  return (
    <section
      aria-labelledby="address-form-heading"
      className="rounded-[2px] border border-line border-t-2 border-t-accent bg-ink-900 p-5"
    >
      <h2 id="address-form-heading" className="text-[18px] font-semibold text-foreground">
        {title}
      </h2>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="mt-4 grid gap-4 sm:grid-cols-2"
      >
        <TextField
          id="address-receiver"
          label="收货人"
          value={values.receiver}
          disabled={submitting}
          error={fieldErrors.receiver}
          onChange={(value) => updateField('receiver', value)}
        />
        <TextField
          id="address-phone"
          label="手机号"
          value={values.phone}
          disabled={submitting}
          error={fieldErrors.phone}
          onChange={(value) => updateField('phone', value)}
        />
        <TextField
          id="address-province"
          label="省"
          value={values.province}
          disabled={submitting}
          error={fieldErrors.province}
          onChange={(value) => updateField('province', value)}
        />
        <TextField
          id="address-city"
          label="市"
          value={values.city}
          disabled={submitting}
          error={fieldErrors.city}
          onChange={(value) => updateField('city', value)}
        />
        <TextField
          id="address-district"
          label="区/县"
          value={values.district}
          disabled={submitting}
          error={fieldErrors.district}
          onChange={(value) => updateField('district', value)}
        />

        <div className="sm:col-span-2">
          <FormField id="address-detail" label="详细地址" error={fieldErrors.detail}>
            {(inputProps) => (
              <textarea
                {...inputProps}
                rows={3}
                value={values.detail}
                disabled={submitting}
                onChange={(event) => updateField('detail', event.target.value)}
                className={fieldInputClassName(fieldErrors.detail !== null, 'resize-y')}
              />
            )}
          </FormField>
        </div>

        {submitError !== null && (
          <p role="alert" className="text-[13px] text-danger sm:col-span-2">
            {submitError}
          </p>
        )}

        <div className="flex items-center gap-3 sm:col-span-2">
          <ActionButton type="submit" intent="primary" disabled={submitting}>
            {submitting ? '保存中…' : '保存'}
          </ActionButton>
          <ActionButton intent="secondary" disabled={submitting} onClick={onCancel}>
            取消
          </ActionButton>
        </div>
      </form>
    </section>
  )
}
