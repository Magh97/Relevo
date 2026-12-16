import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Combobox } from './Combobox.jsx';

const OPTIONS = [
  { value: 'team-1', label: 'Ventas · Lead' },
  { value: 'team-2', label: 'Soporte · Member' },
  { value: 'team-3', label: 'Diseño · Member' },
];

describe('Combobox', () => {
  it('abre la lista al enfocar, filtra sin acentos y selecciona con Enter', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Combobox id="team" ariaLabel="Equipo" options={OPTIONS} value="team-1" onChange={onChange} />);

    const input = screen.getByRole('combobox', { name: 'Equipo' });
    expect(input.value).toBe('Ventas · Lead');
    expect(input).toHaveAttribute('aria-expanded', 'false');

    await user.click(input);
    expect(input).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(screen.getAllByRole('option')).toHaveLength(3);

    await user.type(input, 'diseno');
    expect(screen.getAllByRole('option')).toHaveLength(1);
    expect(screen.getByRole('option', { name: 'Diseño · Member' })).toBeInTheDocument();

    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledWith('team-3', OPTIONS[2]);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(input.value).toBe('Ventas · Lead');
  });

  it('muestra Sin resultados cuando no hay coincidencias', async () => {
    const user = userEvent.setup();
    render(<Combobox id="team" ariaLabel="Equipo" options={OPTIONS} value="team-1" onChange={() => {}} />);
    const input = screen.getByRole('combobox', { name: 'Equipo' });
    await user.click(input);
    await user.type(input, 'zzz');
    expect(screen.queryAllByRole('option')).toHaveLength(0);
    expect(screen.getByRole('status')).toHaveTextContent('Sin resultados');
  });

  it('navega con flechas, Home/End y cierra con Escape restaurando la selección', async () => {
    const user = userEvent.setup();
    render(<Combobox id="team" ariaLabel="Equipo" options={OPTIONS} value="team-1" onChange={() => {}} />);
    const input = screen.getByRole('combobox', { name: 'Equipo' });

    await user.click(input);
    expect(input).toHaveAttribute('aria-activedescendant', 'team-opt-0');
    await user.keyboard('{ArrowDown}');
    expect(input).toHaveAttribute('aria-activedescendant', 'team-opt-1');
    await user.keyboard('{End}');
    expect(input).toHaveAttribute('aria-activedescendant', 'team-opt-2');
    await user.keyboard('{Home}');
    expect(input).toHaveAttribute('aria-activedescendant', 'team-opt-0');
    await user.keyboard('{ArrowUp}');
    expect(input).toHaveAttribute('aria-activedescendant', 'team-opt-2');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(input.value).toBe('Ventas · Lead');
    expect(input).toHaveAttribute('aria-expanded', 'false');
  });

  it('marca la opción seleccionada con aria-selected', async () => {
    const user = userEvent.setup();
    render(<Combobox id="team" ariaLabel="Equipo" options={OPTIONS} value="team-2" onChange={() => {}} />);
    await user.click(screen.getByRole('combobox', { name: 'Equipo' }));
    const selected = screen.getByRole('option', { name: 'Soporte · Member' });
    expect(selected).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('option', { name: 'Ventas · Lead' })).toHaveAttribute('aria-selected', 'false');
  });
});
