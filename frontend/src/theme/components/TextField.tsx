import {
  FieldError,
  Input,
  Label,
  Text,
  TextArea,
  TextField as RACTextField,
  type TextFieldProps as RACTextFieldProps,
} from 'react-aria-components'
import styles from './TextField.module.css'

export interface TextFieldProps extends Omit<RACTextFieldProps, 'className' | 'style'> {
  label: string
  description?: string
  errorMessage?: string
  placeholder?: string
  multiline?: boolean
}

export function TextField({ label, description, errorMessage, placeholder, multiline, ...props }: TextFieldProps) {
  return (
    <RACTextField {...props} className={styles.field} isInvalid={Boolean(errorMessage) || props.isInvalid}>
      <Label className={styles.label}>{label}</Label>
      {multiline ? (
        <TextArea className={`${styles.input} ${styles.area}`} placeholder={placeholder} />
      ) : (
        <Input className={styles.input} placeholder={placeholder} />
      )}
      {description && <Text slot="description" className={styles.description}>{description}</Text>}
      <FieldError className={styles.error}>{errorMessage}</FieldError>
    </RACTextField>
  )
}
