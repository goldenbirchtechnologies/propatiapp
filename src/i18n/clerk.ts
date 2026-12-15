import { useLocale, useMessages } from 'next-intl';
import { useMemo } from 'react';

export function useClerkLanguage() {
  const {authentication: auth, navigation, common} = useMessages();
  const locale = useLocale();
  return useMemo(() => {
    if (locale === 'en') return undefined;
    const emailCode = {title: auth.verifyYourEmail, formTitle: auth.verificationCode, resendButton: auth.resendCode};
    const phoneCode = {title: auth.verificationCode, resendButton: auth.resendCode};
    return {
      locale,
      dividerText: auth.or,
      formFieldLabel__emailAddress: auth.emailAddress,
      formFieldInputPlaceholder__emailAddress: auth.enterYourEmailAddress,
      formFieldLabel__firstName: auth.firstName,
      formFieldLabel__lastName: auth.lastName,
      formFieldInputPlaceholder__firstName: auth.firstName,
      formFieldInputPlaceholder__lastName: auth.lastName,
      formFieldLabel__phoneNumber: common.phoneNumber,
      formFieldLabel__password: auth.password,
      formFieldInputPlaceholder__password: auth.enterYourPassword,
      formFieldLabel__newPassword: auth.newPassword,
      formFieldLabel__confirmPassword: auth.confirmYourPassword,
      formFieldError__notMatchingPasswords: auth.passwordsDoNotMatch,
      formFieldAction__forgotPassword: auth.forgotPassword,
      formButtonPrimary: common.continue,
      formButtonPrimary__verify: auth.verify,
      backButton: common.back,
      footerActionLink__useAnotherMethod: auth.tryAnotherMethod,
      signIn: {
        start: {title: auth.welcomeBack, subtitle: auth.signInToYourPropatiboxAccount, actionText: auth.donTHaveAnAccount, actionLink: auth.signUp},
        password: {title: auth.enterYourPassword, actionLink: auth.forgotPassword},
        forgotPassword: {title: auth.resetYourPassword, resendButton: auth.resendCode},
        resetPassword: {title: auth.setNewPassword},
        emailCode, phoneCode, emailCodeMfa: emailCode, phoneCodeMfa: phoneCode,
      },
      signUp: {
        start: {title: auth.createYourAccount, actionText: auth.alreadyHaveAnAccount, actionLink: navigation.signIn},
        emailCode, phoneCode,
      },
    };
  }, [locale, auth, navigation, common]);
}
