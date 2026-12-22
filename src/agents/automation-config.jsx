// The Automation rule's form for "Silcrow: draft decisions for the clerk", from the documented UI Kit pattern
// (developer.atlassian.com/platform/forge/manifest-reference/modules/automation-action/). One input: the request key.
import React from 'react';
import { view } from '@forge/bridge';
import ForgeReconciler, { Form, Label, Textfield, HelperMessage, Text, useForm, useProductContext } from '@forge/react';

const KeyForm = ({ context }) => {
  const { handleSubmit, register, getValues } = useForm({ defaultValues: { requestKey: '{{issue.key}}', ...context.extension.data?.inputs } });
  const { onChange, ...field } = register('requestKey', { required: true });
  return (
    <Form onSubmit={handleSubmit(data => view.submit(data))}>
      <Label labelFor="requestKey">Request key</Label>
      <Textfield {...field} id="requestKey" onChange={e => { onChange(e); view.submit({ ...getValues(), requestKey: e.target.value }); }} />
      <HelperMessage>Usually {'{{issue.key}}'}. Silcrow drafts decisions for the clerk to review. It decides nothing and sends nothing.</HelperMessage>
    </Form>
  );
};

const App = () => {
  const context = useProductContext();
  return context ? <KeyForm context={context} /> : <Text>Loading...</Text>;
};

ForgeReconciler.render(<App />);
