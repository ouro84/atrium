// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach, type Mock } from 'vitest';
import { render, screen, cleanup, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/profile-actions', () => ({
  updateProfile: vi.fn(),
  updatePassword: vi.fn(),
}));

import { IdentiteClient } from './IdentiteClient';
import { isPrimary } from './test-helpers';
import { updateProfile, updatePassword } from '@/lib/profile-actions';

const PROPS = {
  email: 'jean.dupont@test.local',
  createdAt: '2026-01-15T00:00:00.000Z',
  firstName: 'Jean',
  lastName: 'Dupont',
};

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** jsdom n'a pas matchMedia : on le simule, sans écouteur actif. */
function stubDesktop(matches: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

describe('IdentiteClient — affichage', () => {
  it('I-01 : affiche les initiales et l’email', () => {
    render(<IdentiteClient {...PROPS} />);
    expect(screen.getByText('JD')).toBeInTheDocument();
    expect(screen.getByText('jean.dupont@test.local')).toBeInTheDocument();
  });
});

describe('IdentiteClient — formulaire identité', () => {
  it('I-02 : soumet updateProfile avec prénom/nom modifiés', async () => {
    (updateProfile as unknown as Mock).mockResolvedValue({});
    render(<IdentiteClient {...PROPS} />);

    const prenom = screen.getByLabelText('Prénom');
    await userEvent.clear(prenom);
    await userEvent.type(prenom, 'Jeanne');
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    expect(updateProfile).toHaveBeenCalledWith('Jeanne', 'Dupont');
  });

  it('I-03 : affiche l’erreur retournée par updateProfile', async () => {
    (updateProfile as unknown as Mock).mockResolvedValue({ error: 'Erreur base de données' });
    render(<IdentiteClient {...PROPS} />);

    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Erreur base de données');
  });
});

describe('IdentiteClient — formulaire mot de passe', () => {
  it('I-04 : soumet updatePassword avec le mdp et sa confirmation', async () => {
    (updatePassword as unknown as Mock).mockResolvedValue({});
    render(<IdentiteClient {...PROPS} />);

    await userEvent.click(screen.getByText('Changer le mot de passe', { selector: 'summary' }));
    await userEvent.type(screen.getByLabelText('Nouveau mot de passe'), 'nouveaumdp123');
    await userEvent.type(screen.getByLabelText('Confirmer le mot de passe'), 'nouveaumdp123');
    await userEvent.click(screen.getByRole('button', { name: 'Mettre à jour le mot de passe' }));

    expect(updatePassword).toHaveBeenCalledWith('nouveaumdp123', 'nouveaumdp123');
  });

  it('I-05 : affiche l’erreur retournée par updatePassword', async () => {
    (updatePassword as unknown as Mock).mockResolvedValue({ error: 'La confirmation ne correspond pas' });
    render(<IdentiteClient {...PROPS} />);

    await userEvent.click(screen.getByText('Changer le mot de passe', { selector: 'summary' }));
    await userEvent.type(screen.getByLabelText('Nouveau mot de passe'), 'a');
    await userEvent.type(screen.getByLabelText('Confirmer le mot de passe'), 'b');
    await userEvent.click(screen.getByRole('button', { name: 'Mettre à jour le mot de passe' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('La confirmation ne correspond pas');
  });
});

describe('IdentiteClient — hiérarchie des actions (#196)', () => {
  it('un seul bouton primaire visible : « Enregistrer »', () => {
    render(<IdentiteClient {...PROPS} />);
    const primaries = screen.getAllByRole('button').filter(isPrimary);
    expect(primaries.map(b => b.textContent)).toEqual(['Enregistrer']);
  });

  it('le changement de mot de passe est replié, bouton secondaire', async () => {
    render(<IdentiteClient {...PROPS} />);
    const summary = screen.getByText('Changer le mot de passe', { selector: 'summary' });
    expect(summary.closest('details')).not.toHaveAttribute('open');
    await userEvent.click(summary);
    const submit = screen.getByRole('button', { name: 'Mettre à jour le mot de passe' });
    expect(submit.className).not.toContain('bg-primary');
  });

  it('n’affiche plus les compteurs Panthéon / catégories (déplacés)', () => {
    render(<IdentiteClient {...PROPS} />);
    expect(screen.queryByText(/cartes au Panthéon/)).not.toBeInTheDocument();
    expect(screen.queryByText(/catégories actives/)).not.toBeInTheDocument();
  });
});

describe('IdentiteClient — mot de passe ouvert sur bureau seulement (#196, PR 5)', () => {
  const passwordDetails = () =>
    screen.getByText('Changer le mot de passe', { selector: 'summary' }).closest('details') as HTMLDetailsElement;

  it('ouvert d’emblée quand la requête bureau correspond', () => {
    stubDesktop(true);
    render(<IdentiteClient {...PROPS} />);
    expect(passwordDetails()).toHaveAttribute('open');
  });

  it('fermé quand la requête bureau ne correspond pas', () => {
    stubDesktop(false);
    render(<IdentiteClient {...PROPS} />);
    expect(passwordDetails()).not.toHaveAttribute('open');
  });

  it('le choix de l’utilisateur prime sur la requête média', async () => {
    stubDesktop(true);
    render(<IdentiteClient {...PROPS} />);
    await userEvent.click(screen.getByText('Changer le mot de passe', { selector: 'summary' }));
    await waitFor(() => expect(passwordDetails()).not.toHaveAttribute('open'));
  });

  it('un email de 60 caractères sans espace passe à la ligne sans élargir la colonne', () => {
    const email = `${'a'.repeat(54)}@b.fr`;
    render(<IdentiteClient {...PROPS} email={email} />);
    const node = screen.getByText(email);
    expect(node.className).toContain('[overflow-wrap:anywhere]');
    expect(node.className).toContain('min-w-0');
  });

  it('l’ouverture posée par React (bureau) n’est pas un choix de l’utilisateur : la requête média reprend la main', async () => {
    let matches = false;
    const listeners = new Set<() => void>();
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        get matches() {
          return matches;
        },
        media: query,
        addEventListener: (_: string, cb: () => void) => listeners.add(cb),
        removeEventListener: (_: string, cb: () => void) => listeners.delete(cb),
      })),
    );
    render(<IdentiteClient {...PROPS} />);
    expect(passwordDetails()).not.toHaveAttribute('open');

    // Passage sur bureau : React ouvre le details, ce qui déclenche un événement toggle.
    act(() => {
      matches = true;
      listeners.forEach(cb => cb());
    });
    await waitFor(() => expect(passwordDetails()).toHaveAttribute('open'));
    await new Promise(resolve => setTimeout(resolve, 20)); // laisse passer l'événement toggle

    // Retour sur téléphone : personne n'a ouvert à la main, le details doit se refermer.
    act(() => {
      matches = false;
      listeners.forEach(cb => cb());
    });
    await waitFor(() => expect(passwordDetails()).not.toHaveAttribute('open'));
  });
});

