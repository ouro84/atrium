import { configDefaults, defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['**/*.test.{ts,tsx}'],
    // Les worktrees des sous-agents (.claude/worktrees/*) contiennent une copie du dépôt
    // et leur propre node_modules : sans cette exclusion, un `vitest run` lancé à la racine
    // exécute aussi leurs tests, qui échouent sur un second React.
    exclude: [...configDefaults.exclude, '.claude/**'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
});
