import ConversionTool from './ConversionTool';
import { convert, conversions } from './jsonConversion';

const JsonConverter = () => {
  return <ConversionTool title="JSON Converter" options={conversions} convert={convert} />;
};

export default JsonConverter;
