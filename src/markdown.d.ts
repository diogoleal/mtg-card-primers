/** The templates in templates/*.md, bundled as text by esbuild. */
declare module '*.md' {
	const text: string;
	export default text;
}
