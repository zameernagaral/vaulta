import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

jest.mock('../src/services/env', () => ({ config: { success: true } }));

test('signed-out deep link stays out of the ledger', async () => {
  await renderRouter('app', { initialUrl: '/accounts' });
  expect(await screen.findByText('Preview shell')).toBeTruthy();
  expect(screen.queryByText('All accounts')).toBeNull();
});

test('preview opens Records and navigates to a budget sheet', async () => {
  await renderRouter('app');
  await fireEvent.press(await screen.findByText('Preview shell'));
  expect(await screen.findByText('No entries')).toBeTruthy();
  await fireEvent.press(screen.getByText('Budgets'));
  await fireEvent.press(await screen.findByText('Bills and goals'));
  expect(await screen.findByText('No savings jars yet')).toBeTruthy();
  await fireEvent.press(screen.getByText('Close'));
  expect(await screen.findByText('No budgets set')).toBeTruthy();
});

test('preview can lock and return to signed-out navigation', async () => {
  await renderRouter('app');
  await fireEvent.press(await screen.findByText('Preview shell'));
  await fireEvent.press(await screen.findByLabelText('Settings'));
  await fireEvent.press(await screen.findByText('Preview lock'));
  expect(await screen.findByText('Vaulta locked')).toBeTruthy();
  expect(screen.queryByText('No entries')).toBeNull();
  await fireEvent.press(screen.getByText('Exit preview'));
  expect(await screen.findByText('Preview shell')).toBeTruthy();
});

test('quick entry expands and accepts a draft', async () => {
  await renderRouter('app');
  await fireEvent.press(await screen.findByText('Preview shell'));
  await fireEvent.press(await screen.findByLabelText('Add transaction'));
  await fireEvent.press(await screen.findByText('Expand'));
  expect(screen.getByText('Collapse')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Draft only'), '180 snacks');
  expect(screen.getByDisplayValue('180 snacks')).toBeTruthy();
});
