import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { OrderType } from '@freitty/contracts';
import { ApiError } from '../../../lib/api-client';
import { ErrorState } from '../../../components/ui/error-state';
import { Spinner } from '../../../components/ui/spinner';
import { StepIndicator } from './components/step-indicator';
import { TypePickerStep } from './components/type-picker-step';
import { OrderFormStep } from './components/order-form-step';
import { ReviewStep, type ReviewAction } from './components/review-step';
import { useCarriers, useDraftOrder, useHubs } from './use-order-create-data';
import { useCreateOrder, useSubmitOrder, useUpdateOrder } from './use-order-create-mutations';
import { createEmptyFormState, draftToFormState, emptySubOrderRow, validateForm } from './order-form-state';
import type { FormErrors, OrderFormState, WizardStep } from './order-form-types';

const NEW_ORDER_PLACEHOLDER_NUMBER = 'FR00XXXX';

export function NewOrderPage() {
  const [searchParams] = useSearchParams();
  const draftNumber = searchParams.get('draft');
  const isDraftMode = draftNumber !== null;
  const navigate = useNavigate();

  const hubsQuery = useHubs();
  const carriersQuery = useCarriers();
  const draftQuery = useDraftOrder(draftNumber);

  const createOrder = useCreateOrder();
  const updateOrder = useUpdateOrder();
  const submitOrder = useSubmitOrder();

  const [step, setStep] = useState<WizardStep>(isDraftMode ? 2 : 1);
  const [form, setForm] = useState<OrderFormState>(createEmptyFormState());
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [loadedDraftNumber, setLoadedDraftNumber] = useState<string | null>(null);

  // Rehydrate the wizard from the existing draft as soon as both the order and the
  // carrier list (needed to resolve carrierLabel -> carrierId) are in. Adjusting state
  // during render — not an Effect — per https://react.dev/learn/you-might-not-need-an-effect.
  if (isDraftMode && draftQuery.data && carriersQuery.data && loadedDraftNumber !== draftQuery.data.number) {
    setLoadedDraftNumber(draftQuery.data.number);
    setForm(draftToFormState(draftQuery.data, carriersQuery.data));
  }
  const draftInitialized = loadedDraftNumber !== null;

  const patchForm = (patch: Partial<OrderFormState>) => setForm((prev) => ({ ...prev, ...patch }));

  const handleSelectType = (type: OrderType) => {
    setForm((prev) => ({
      ...prev,
      type,
      services: type === OrderType.CROSS_DOCK ? prev.services : [],
      subOrders: type === OrderType.CONSOLIDATION && prev.subOrders.length === 0 ? [emptySubOrderRow()] : prev.subOrders,
    }));
    setStep(2);
  };

  const handleNextFromForm = () => {
    const result = validateForm(form, false);
    setErrors(result.errors);
    if (result.valid) {
      setSubmitError(null);
      setStep(3);
    }
  };

  const orderNumberForPreview = isDraftMode ? (draftNumber as string) : NEW_ORDER_PLACEHOLDER_NUMBER;

  const handleCreate = async (asDraft: boolean) => {
    const result = validateForm(form, asDraft);
    setErrors(result.errors);
    if (!result.valid || !result.data) {
      setSubmitError('Please fix the highlighted fields before continuing.');
      setStep(2);
      return;
    }
    setSubmitError(null);
    try {
      const order = await createOrder.mutateAsync(result.data);
      navigate(asDraft ? '/orders' : `/orders/${order.number}`);
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : 'Failed to create order.');
    }
  };

  const handleSaveDraftChanges = async () => {
    if (!draftNumber) return;
    const result = validateForm(form, true);
    setErrors(result.errors);
    if (!result.valid || !result.data) {
      setSubmitError('Please fix the highlighted fields before continuing.');
      setStep(2);
      return;
    }
    setSubmitError(null);
    try {
      await updateOrder.mutateAsync({ number: draftNumber, input: result.data });
      navigate('/orders');
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : 'Failed to save draft.');
    }
  };

  const handleSubmitDraft = async () => {
    if (!draftNumber) return;
    const result = validateForm(form, false);
    setErrors(result.errors);
    if (!result.valid || !result.data) {
      setSubmitError('Please fix the highlighted fields before continuing.');
      setStep(2);
      return;
    }
    setSubmitError(null);
    try {
      await updateOrder.mutateAsync({ number: draftNumber, input: result.data });
      const order = await submitOrder.mutateAsync(draftNumber);
      navigate(`/orders/${order.number}`);
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : 'Failed to submit order.');
    }
  };

  if (isDraftMode && draftQuery.isError) {
    return (
      <ErrorState
        title="Couldn't load this draft"
        message={draftQuery.error instanceof ApiError ? draftQuery.error.message : undefined}
        onRetry={() => void draftQuery.refetch()}
      />
    );
  }

  if (hubsQuery.isError || carriersQuery.isError) {
    return (
      <ErrorState
        title="Couldn't load order form data"
        message="Hubs or carriers failed to load."
        onRetry={() => {
          void hubsQuery.refetch();
          void carriersQuery.refetch();
        }}
      />
    );
  }

  const stillLoadingDraft = isDraftMode && (draftQuery.isLoading || !draftInitialized);
  const referenceDataLoading = step >= 2 && (hubsQuery.isLoading || carriersQuery.isLoading);

  if (stillLoadingDraft || referenceDataLoading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner size="lg" />
      </div>
    );
  }

  const draftEditActions: { primary: ReviewAction; secondary: ReviewAction } = {
    primary: {
      label: submitOrder.isPending || updateOrder.isPending ? 'Submitting…' : 'Submit order',
      onClick: () => void handleSubmitDraft(),
      disabled: updateOrder.isPending || submitOrder.isPending,
    },
    secondary: {
      label: updateOrder.isPending ? 'Saving…' : 'Save changes',
      onClick: () => void handleSaveDraftChanges(),
      disabled: updateOrder.isPending || submitOrder.isPending,
    },
  };

  const createActions: { primary: ReviewAction; secondary: ReviewAction } = {
    primary: {
      label: createOrder.isPending ? 'Creating…' : 'Create order',
      onClick: () => void handleCreate(false),
      disabled: createOrder.isPending,
    },
    secondary: {
      label: createOrder.isPending ? 'Saving…' : 'Save as draft',
      onClick: () => void handleCreate(true),
      disabled: createOrder.isPending,
    },
  };

  const actions = isDraftMode ? draftEditActions : createActions;

  return (
    <div className="mx-auto max-w-3xl">
      {step === 1 ? (
        <TypePickerStep onSelect={handleSelectType} />
      ) : (
        <div className="overflow-hidden rounded-[10px] border border-fc-border bg-white">
          <StepIndicator current={step} />
          {step === 2 && (
            <OrderFormStep
              form={form}
              onChange={patchForm}
              errors={errors}
              hubs={hubsQuery.data ?? []}
              carriers={carriersQuery.data ?? []}
              orderNumberForPreview={orderNumberForPreview}
              canGoBack={!isDraftMode}
              onBack={() => setStep(1)}
              onNext={handleNextFromForm}
            />
          )}
          {step === 3 && (
            <ReviewStep
              form={form}
              hubs={hubsQuery.data ?? []}
              carriers={carriersQuery.data ?? []}
              orderNumberForPreview={orderNumberForPreview}
              onBack={() => setStep(2)}
              primaryAction={actions.primary}
              secondaryAction={actions.secondary}
              submitError={submitError}
            />
          )}
        </div>
      )}
    </div>
  );
}
