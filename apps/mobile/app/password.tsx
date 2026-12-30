import { router } from 'expo-router';
import { ChangePasswordForm } from '../src/ui/change-password';

/** Password change opened from the account. */
export default function PasswordScreen() {
  return <ChangePasswordForm onDone={() => router.back()} />;
}
