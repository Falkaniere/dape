// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { cents } from '@dape/core';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { NextBill } from '@/components/map/next-bill';

const bill = { billId: 'l', description: 'Luz', amount: cents(31000), due: '2026-12-18' as never, day: 18, weekDay: 'sex' as const };

describe('NextBill', () => {
  it('says what is due, when and how much', () => {
    render(<NextBill bill={{ ...bill, daysLeft: 2 }} />);
    expect(screen.getByRole('link')).toHaveTextContent('Próxima conta: Luz, sextaR$ 310,00');
  });
  it('an unpaid overdue bill is called overdue', () => {
    render(<NextBill bill={{ ...bill, daysLeft: -3 }} />);
    expect(screen.getByRole('link')).toHaveTextContent('Conta vencida: Luz, dia 18');
  });
});
