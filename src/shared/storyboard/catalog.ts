export const modes = [
  'Hybrid',
  'Semantic',
  'Sentence',
  'Paragraph',
  'Narration',
  'Silence',
  'Fixed',
  'Keyword',
  'Chapter',
  'Marker'
] as const
export const inputs = ['Writer', 'Direct', 'Captions', 'Whisper', 'TTS', 'Timeline', 'Markers'] as const
export const styles = [
  'YouTube',
  'Economic',
  'Career',
  'Industrial',
  'Documentary',
  'Science',
  'Growth',
  'History',
  'Shorts',
  'Custom'
] as const
export const pace = {
  Ultra: [1, 2],
  Fast: [2, 4],
  Dynamic: [3, 6],
  Standard: [5, 8],
  Documentary: [7, 12],
  Detailed: [10, 20],
  Custom: [3, 14]
}
export const roles = [
  'Opening',
  'Hook',
  'Introduction',
  'Chapter Title',
  'Explanation',
  'Background',
  'Historical Context',
  'Information',
  'Example',
  'Comparison',
  'Ranking',
  'Statistics',
  'Data Visualization',
  'Map',
  'Timeline',
  'Technology',
  'Product',
  'Person',
  'Company',
  'Interview',
  'Real Footage',
  'Simulation',
  'Problem',
  'Solution',
  'Warning',
  'Highlight',
  'Summary',
  'Conclusion',
  'Call to Action',
  'Outro'
] as const
export const priorities = ['Critical', 'High', 'Normal', 'Supporting', 'Optional'] as const
export const visuals = [
  'Real Video',
  'Stock Video',
  'Still Image',
  'AI Image',
  'AI Video',
  'Motion Graphics',
  'Infographic',
  'Chart',
  'Map',
  'Timeline Graphic',
  'Text Animation',
  'Number Counter',
  '3D Simulation',
  'Technical Diagram',
  'Comparison Table',
  'Screenshot',
  'Icon Animation',
  'Document Highlight',
  'Mixed Composition',
  'Existing Media'
] as const
export const footage = [
  'Required',
  'Preferred',
  'Stock',
  'Illustration',
  'Simulation',
  'Graphics',
  'Review'
] as const
export const disclosures = [
  'Original',
  'Illustration',
  'AI Generated',
  'Simulation',
  'Reconstruction',
  'Reference'
] as const
export const paintings = [
  'Photorealistic',
  'Cinematic',
  'Documentary Illustration',
  'Oil Painting',
  'Watercolor',
  'Digital Illustration',
  '3D Render',
  'Technical Illustration',
  'Isometric',
  'Minimal Infographic',
  'Custom'
] as const
export const charts = [
  'Bar',
  'Horizontal Bar',
  'Line',
  'Area',
  'Pie',
  'Donut',
  'Counter',
  'Comparison Table',
  'Progress',
  'Timeline',
  'Ranking'
] as const
export const maps = [
  'World',
  'Country',
  'Regional',
  'City',
  'Marker',
  'Route',
  'Comparison',
  'Industrial Complex',
  'Satellite Reference',
  'Custom'
] as const
export const cameras = [
  'Extreme Wide',
  'Wide',
  'Full',
  'Medium Wide',
  'Medium',
  'Medium Close Up',
  'Close Up',
  'Extreme Close Up',
  'Overhead',
  'Point of View',
  'Over the Shoulder',
  'Establishing',
  'Detail',
  'Insert',
  'Aerial',
  'Technical Cutaway'
] as const
export const angles = [
  'Eye Level',
  'High Angle',
  'Low Angle',
  'Top Down',
  'Three Quarter',
  'Side',
  'Front',
  'Rear',
  'Isometric'
] as const
export const motions = [
  'Static',
  'Slow Zoom In',
  'Slow Zoom Out',
  'Pan Left',
  'Pan Right',
  'Tilt Up',
  'Tilt Down',
  'Push In',
  'Pull Out',
  'Tracking',
  'Orbit',
  'Dolly',
  'Ken Burns',
  'Parallax',
  'Focus Change',
  'Reveal'
] as const
export const transitions = [
  'Cut',
  'Cross Dissolve',
  'Fade In',
  'Fade Out',
  'Dip To Black',
  'Slide',
  'Push',
  'Zoom',
  'Blur',
  'Wipe',
  'Match Cut'
] as const
export const graphics = [
  'None',
  'Main Title',
  'Chapter Title',
  'Lower Third',
  'Keyword Highlight',
  'Number Counter',
  'Ranking Number',
  'Comparison Panel',
  'Information Card',
  'Callout',
  'Arrow',
  'Label',
  'Icon Animation',
  'Timeline',
  'Data Panel',
  'Source Citation'
] as const
export const states = [
  'Missing',
  'Planned',
  'Search Required',
  'Generation Required',
  'Candidate Available',
  'Selected',
  'Approved',
  'Linked',
  'Offline',
  'Needs Replacement'
] as const
export const scopes = ['Scene', 'Shot', 'Paragraph', 'Chapter', 'Changed', 'Missing', 'All'] as const
export const routes = [
  'New Sequence',
  'Add Selection',
  'Replace Generated',
  'Replace Range',
  'Update Linked',
  'Markers Only'
] as const
export const views = [
  'Compact',
  'Large',
  'List',
  'Table',
  'Script',
  'Chapter',
  'Timeline',
  'Presentation'
] as const
export const lists = [
  'Storyboard',
  'Chapter',
  'Production',
  'Shots',
  'Stock',
  'Images',
  'Camera',
  'Graphics',
  'Audio',
  'Sources',
  'Missing',
  'Review'
] as const
export const formats = ['JSON', 'CSV', 'Markdown', 'TXT', 'PDF', 'DOCX', 'XLSX'] as const
export const edits = [
  'Add',
  'Delete',
  'Duplicate',
  'Split',
  'Merge',
  'Move',
  'Resize',
  'Add Shot',
  'Remove Shot'
] as const
export const reorder = ['Visuals', 'Script + Visuals', 'Keep Timing', 'Resync'] as const
