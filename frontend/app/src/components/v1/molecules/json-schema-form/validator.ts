import type { ValidatorType } from '@rjsf/utils';
import { customizeValidator } from '@rjsf/validator-ajv8';
import Ajv2020 from 'ajv/dist/2020';
import draft07MetaSchema from 'ajv/dist/refs/json-schema-draft-07.json';

// A schema that does not compile (an unresolvable `$ref`, say) says nothing
// about the input, so it yields no errors rather than rejecting every value.
// The form validates on every change, so each schema's compile result is
// checked once, without any input, and remembered.
function skipUncompilableSchemas(validator: ValidatorType): ValidatorType {
  const validateFormData = validator.validateFormData.bind(validator);
  const compiles = new WeakMap<object, boolean>();
  validator.validateFormData = (formData, schema, ...rest) => {
    let ok = compiles.get(schema);
    if (ok === undefined) {
      const { validationError } = validator.rawValidation(schema);
      ok = !validationError;
      compiles.set(schema, ok);
      if (validationError) {
        console.warn('Skipping validation: input schema does not compile', {
          error: validationError,
        });
      }
    }
    return ok
      ? validateFormData(formData, schema, ...rest)
      : { errors: [], errorSchema: {} };
  };
  return validator;
}

// The SDKs emit draft 2020-12 (zod 4 declares it in `$schema`; pydantic v2
// targets it without saying so). Older TypeScript SDKs registered
// zod-to-json-schema output, which declares draft-07, and some keywords mean
// different things across the two (an `items` array is a tuple only in
// draft-07), so each schema is validated under the dialect it declares.
const draft2020Validator = skipUncompilableSchemas(
  customizeValidator({ AjvClass: Ajv2020 }),
);
// Ajv knows the draft-07 meta-schema by its http id only, and schemas also
// name it over https.
const draft07Validator = skipUncompilableSchemas(
  customizeValidator({
    additionalMetaSchemas: [
      {
        ...draft07MetaSchema,
        $id: 'https://json-schema.org/draft-07/schema',
      },
    ],
  }),
);

const DRAFT_07 = /^https?:\/\/json-schema\.org\/draft-07\/schema#?$/;

export function validatorFor(schema: object): ValidatorType {
  const declared = (schema as { $schema?: unknown }).$schema;
  return typeof declared === 'string' && DRAFT_07.test(declared)
    ? draft07Validator
    : draft2020Validator;
}
