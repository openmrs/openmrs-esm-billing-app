import useSWR from 'swr';
import { openmrsFetch, restBaseUrl, type Visit } from '@openmrs/esm-framework';
import { apiBasePath } from '../../constants';

type PaymentMethod = {
  uuid: string;
  description: string;
  name: string;
  retired: boolean;
};

const swrOption = {
  errorRetryCount: 2,
};

export const usePaymentModes = () => {
  const url = `${apiBasePath}paymentMode`;
  const { data, isLoading, error, mutate } = useSWR<{ data: { results: Array<PaymentMethod> } }>(
    url,
    openmrsFetch,
    swrOption,
  );

  return {
    paymentModes: data?.data?.results ?? [],
    isLoading,
    mutate,
    error,
  };
};

export const updateBillVisitAttribute = async (visitUuid: string, pendingPaymentAttributeTypeUuid?: string) => {
  if (!visitUuid || !pendingPaymentAttributeTypeUuid) {
    return;
  }

  const visitResponse = await openmrsFetch<{
    uuid: string;
    attributes: Array<{ uuid: string; voided?: boolean; attributeType: { uuid: string } }>;
  }>(`${restBaseUrl}/visit/${visitUuid}?v=custom:(uuid,attributes:(uuid,voided,attributeType:(uuid)))`);

  const pendingPaymentAttributeUuid = visitResponse?.data?.attributes?.find(
    (attribute) => attribute.attributeType.uuid === pendingPaymentAttributeTypeUuid && !attribute.voided,
  )?.uuid;

  if (!pendingPaymentAttributeUuid) {
    return;
  }

  return openmrsFetch(`${restBaseUrl}/visit/${visitUuid}/attribute/${pendingPaymentAttributeUuid}`, {
    body: { value: false },
    headers: {
      'Content-Type': 'application/json',
    },
    method: 'POST',
  });
};
