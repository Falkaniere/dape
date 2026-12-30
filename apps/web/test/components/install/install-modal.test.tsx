// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
const nav = vi.hoisted(() => ({ path: '/now' }));
vi.mock('next/navigation', () => ({ usePathname: () => nav.path }));
import { InstallModal } from '@/components/install/install-modal';
import { createInstallPromptStore } from '@/client/install/prompt-store';
import type { InstallPlatform } from '@/client/install/platform';

// jsdom does not implement showModal; the real one is covered by e2e/install.spec.ts.
HTMLDialogElement.prototype.showModal = function showModal() { this.open = true; };

const target = new EventTarget();
const noContent = async () => new Response(null, { status: 204 });

function setup(platform: InstallPlatform | null, options: { installed?: boolean; prompt?: () => Promise<unknown> } = {}) {
  const store = createInstallPromptStore();
  store.connect(target);
  const prompt = vi.fn(options.prompt ?? (async () => undefined));
  const offer = () => act(() => { target.dispatchEvent(Object.assign(new Event('beforeinstallprompt'), { prompt })); });
  const send = vi.fn(async () => new Response(null, { status: 204 }));
  const view = render(<InstallModal store={store} send={send} readDevice={() => ({ platform, installed: options.installed ?? false })} />);
  return { offer, prompt, send, ...view };
}

describe('InstallModal', () => {
  beforeEach(() => {
    localStorage.clear();
    document.cookie = 'dape-install-shown=; max-age=0';
    document.body.innerHTML = '<main></main>';
  });

  it('on iOS it shows the steps, with the label the system uses, and no install button', () => {
    setup('ios');
    expect(screen.getByRole('dialog', { name: 'Deixe o dápé na tela inicial' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText('Adicionar à Tela de Início')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Adicionar à tela inicial' })).toBeNull();
  });
  it('on iOS it shows once, even if who followed the steps never dismissed it', () => {
    const { send, unmount } = setup('ios');
    expect(send).toHaveBeenCalledWith('/api/install/shown', { method: 'POST', keepalive: true });
    unmount();
    setup('ios');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('waits for a screen: passing by one that only redirects does not use it up', () => {
    document.body.innerHTML = '';
    const { send, unmount } = setup('ios');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(send).not.toHaveBeenCalled();
    unmount();
    document.body.innerHTML = '<main></main>';
    setup('ios');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
  it('on iOS, asks the server again to keep what only the browser remembers, until it does', () => {
    localStorage.setItem('dape-install-dismissed-at', '1');
    const before = setup('ios');
    expect(before.send).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).toBeNull();
    before.unmount();
    document.cookie = 'dape-install-shown=1';
    expect(setup('ios').send).not.toHaveBeenCalled();
  });
  it('on Android, dismissed long ago and still not installed, it comes back', () => {
    localStorage.setItem('dape-install-dismissed-at', '1');
    setup('android').offer();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
  it('on Android it waits for the browser offer', () => {
    const { offer } = setup('android');
    expect(screen.queryByRole('dialog')).toBeNull();
    offer();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.queryByRole('list')).toBeNull();
  });
  it('on Android the button opens the native prompt and closes the modal', async () => {
    const { offer, prompt } = setup('android');
    offer();
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar à tela inicial' }));
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('survives the browser refusing to open the prompt', async () => {
    const { offer } = setup('android', { prompt: () => Promise.reject(new Error('already used')) });
    offer();
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar à tela inicial' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('"Agora não" closes it and it does not come back on the next visit', async () => {
    const { offer, unmount } = setup('android');
    offer();
    await userEvent.click(screen.getByRole('button', { name: 'Agora não' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    unmount();
    setup('android').offer();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('Esc or the Back gesture also counts as a dismissal', () => {
    const { offer, unmount } = setup('android');
    offer();
    fireEvent(screen.getByRole('dialog'), new Event('close'));
    expect(screen.queryByRole('dialog')).toBeNull();
    unmount();
    setup('android').offer();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('waits for the next screen when the tour is open', () => {
    window.history.replaceState(null, '', '/now?tour=1');
    const store = createInstallPromptStore();
    const readDevice = () => ({ platform: 'ios' as const, installed: false });
    const { rerender } = render(<InstallModal store={store} readDevice={readDevice} send={noContent} />);
    window.history.replaceState(null, '', '/now');
    rerender(<InstallModal store={store} readDevice={readDevice} send={noContent} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    nav.path = '/spending';
    rerender(<InstallModal store={store} readDevice={readDevice} send={noContent} />);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    nav.path = '/now';
  });
  it('on Android, an offer that arrives during a tour opened from Ajustes waits too', () => {
    nav.path = '/settings';
    const store = createInstallPromptStore();
    store.connect(target);
    const readDevice = () => ({ platform: 'android' as const, installed: false });
    const { rerender } = render(<InstallModal store={store} readDevice={readDevice} send={noContent} />);
    window.history.replaceState(null, '', '/now?tour=1');
    nav.path = '/now';
    rerender(<InstallModal store={store} readDevice={readDevice} send={noContent} />);
    act(() => { target.dispatchEvent(Object.assign(new Event('beforeinstallprompt'), { prompt: vi.fn() })); });
    expect(screen.queryByRole('dialog')).toBeNull();
    window.history.replaceState(null, '', '/spending');
    nav.path = '/spending';
    rerender(<InstallModal store={store} readDevice={readDevice} send={noContent} />);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    nav.path = '/now';
  });
  it('shows nothing on a computer or when the app is already installed', () => {
    setup(null).offer();
    setup('ios', { installed: true });
    setup('android', { installed: true }).offer();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
