import tseslint from 'typescript-eslint'
export default [{ ignores: ['.tools/**', 'out/**', 'test-results/**'] }, ...tseslint.configs.recommended]
