import ConversionTool from './ConversionTool';
import { convert, conversions } from './jsonConversion';

export default function JsonConverter() {
  return <ConversionTool title="JSON Converter" options={conversions} convert={convert} />;
}
