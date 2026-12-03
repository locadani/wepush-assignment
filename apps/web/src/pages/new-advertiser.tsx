import type { NewUserResponse } from '@wepush/api/contract';
import { MAX_NAME_LENGTH } from '@wepush/core';
import { useState } from 'react';
import { FormField } from '@/components/form-field.tsx';
import { NewUserForm } from '@/components/new-user-form.tsx';
import { Input } from '@/components/ui/input';

export function NewAdvertiserPage() {
  const [name, setName] = useState('');
  return (
    <NewUserForm
      title="New advertiser"
      path="/api/advertisers"
      request={{ name }}
      next={({ id }: NewUserResponse) => `/advertisers/${id}/campaigns`}
      submitLabel="Create advertiser"
    >
      {(errors) => (
        <FormField id="name" label="Name" error={errors.name}>
          <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={MAX_NAME_LENGTH} />
        </FormField>
      )}
    </NewUserForm>
  );
}
