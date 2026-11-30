import { prepareSchema } from './prepare-schema';
import { templates, widgets } from './templates';
import { validatorFor } from './validator';
import Form from '@rjsf/core';
import {
  ErrorTransformer,
  getDefaultFormState,
  type RJSFSchema,
} from '@rjsf/utils';
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';

const transformErrors: ErrorTransformer = (errors) =>
  errors.map((error) =>
    error.name === 'required' ? { ...error, message: 'Required' } : error,
  );

type JsonSchemaFormProps = {
  schema: object;
  // read once on mount: the form owns its state afterwards
  initialValue: unknown;
  onChange: (value: unknown) => void;
};

export type JsonSchemaFormHandle = {
  // Validates the current value against the schema and shows its errors on
  // every field, including ones the user has not touched yet. `unshownError`
  // is set when the value is invalid but the form found nothing to show, so
  // the caller can report it instead.
  validate: () => { valid: boolean; unshownError?: string };
};

// Default export so callers can React.lazy() it and keep rjsf and ajv out of
// the main bundle.
export default forwardRef<JsonSchemaFormHandle, JsonSchemaFormProps>(
  function JsonSchemaForm({ schema, initialValue, onChange }, ref) {
    const { schema: rjsfSchema, uiSchema } = useMemo(
      () => prepareSchema(schema),
      [schema],
    );
    const validator = useMemo(() => validatorFor(schema), [schema]);
    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;

    const formRef = useRef<Form>(null);
    useImperativeHandle(ref, () => ({
      validate: () => {
        const form = formRef.current;
        if (!form) {
          return { valid: false };
        }
        // The form renders a rewrite of the schema that drops null from
        // optional nullable fields, so the value is judged by the declared
        // schema; the rewrite is only used to show the field errors. The
        // value is judged as serialized, since that is what gets sent: a
        // cleared map value is undefined in the form and absent once sent.
        const sent: unknown = JSON.parse(
          JSON.stringify(form.state.formData ?? {}),
        );
        const { errors } = validator.validateFormData(
          sent,
          schema as RJSFSchema,
        );
        if (errors.length === 0) {
          return { valid: true };
        }
        const shown = !form.validateForm();
        return {
          valid: false,
          unshownError: shown ? undefined : errors[0].stack,
        };
      },
    }));

    const [formData] = useState(() =>
      getDefaultFormState(validator, rjsfSchema, initialValue, rjsfSchema),
    );

    // the form displays schema defaults, so report that value rather than
    // leaving the caller with the pre-form input
    useEffect(() => {
      onChangeRef.current(formData);
    }, [formData]);

    return (
      <Form
        ref={formRef}
        className="rjsf"
        schema={rjsfSchema}
        uiSchema={uiSchema}
        templates={templates}
        widgets={widgets}
        validator={validator}
        transformErrors={transformErrors}
        formData={formData}
        onChange={(e) => onChangeRef.current(e.formData)}
        liveValidate="onChange"
        showErrorList={false}
        noHtml5Validate
      />
    );
  },
);
