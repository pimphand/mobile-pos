import type { Customer } from '@/types';
import { http } from './client';

interface CustomerListResponse {
  customers?: Customer[];
}

export async function searchCustomers(query: string): Promise<Customer[]> {
  const term = query.trim();
  if (!term) return [];

  const { data } = await http.get<CustomerListResponse>('/v1/customers/search', {
    params: { query: term, page: 1, per_page: 20 },
  });
  return data.customers ?? [];
}

export async function createCustomer(name: string, phone?: string): Promise<Customer> {
  const { data } = await http.post<{ customer: Customer }>('/v1/customers', {
    name: name.trim(),
    phone: phone?.trim() || undefined,
  });
  return data.customer;
}
