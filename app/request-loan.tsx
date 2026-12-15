import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DatePickerField } from '@/components/date-picker-field';
import { useToast } from '@/context/ToastContext';
import { useAppPalette } from '@/hooks/use-app-palette';
import { AccountService, type LoanProductDto, type UserSearchDto } from '@/services/accountService';
import { RoleService } from '@/services/role-service';

interface Guarantor {
  id: string;
  name: string;
  joinDate: string;
  avatar: string;
  selected: boolean;
}

interface FloatingDropdownProps {
  options: string[];
  onSelect: (value: string) => void;
  selectedValue: string;
  placeholder: string;
  isOpen: boolean;
  setIsOpen: (value: boolean) => void;
  isDark: boolean;
  cardBg: string;
  inputBg: string;
  inputBorder: string;
  textPrimary: string;
  textSecondary: string;
  primary: string;
}

const FloatingDropdown = ({ options, onSelect, selectedValue, placeholder, isOpen, setIsOpen, isDark, cardBg, inputBg, inputBorder, textPrimary, textSecondary, primary }: FloatingDropdownProps) => (
  <View style={[styles.dropdownContainer, isOpen && { zIndex: 1000 }]}>
    <TouchableOpacity
      style={[styles.dropdown, { backgroundColor: inputBg, borderColor: isOpen ? primary : inputBorder }]}
      onPress={() => setIsOpen(!isOpen)}>
      <Text style={[styles.dropdownText, { color: selectedValue ? textPrimary : textSecondary }]}>{selectedValue || placeholder}</Text>
      <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={20} color={textSecondary} />
    </TouchableOpacity>
    {isOpen && (
      <View style={[styles.floatingMenu, { backgroundColor: cardBg, borderColor: inputBorder }]}>
        <ScrollView style={{ maxHeight: 200 }} nestedScrollEnabled>
          {options.map((option) => (
            <TouchableOpacity
              key={option}
              style={[styles.modalOption, selectedValue === option && { backgroundColor: isDark ? '#2D3748' : '#F7FAFC' }]}
              onPress={() => { onSelect(option); setIsOpen(false); }}>
              <Text style={[styles.modalOptionText, { color: textPrimary }]}>{option}</Text>
              {selectedValue === option && <Ionicons name="checkmark" size={18} color={primary} />}
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
    )}
  </View>
);

const RequestLoanScreen = () => {
  const router = useRouter();
  const { showToast } = useToast();
  const { isDark, colors, common } = useAppPalette();

  const [loanType, setLoanType] = useState<string>('');
  const [amount, setAmount] = useState('');
  const [purpose, setPurpose] = useState('');
  const [duration, setDuration] = useState('12');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [repaymentSource, setRepaymentSource] = useState('Bank Transfer');
  const [guarantors, setGuarantors] = useState<Guarantor[]>([]);
  const [searchGuarantors, setSearchGuarantors] = useState('');
  const [showLoanTypeModal, setShowLoanTypeModal] = useState(false);
  const [showRepaymentModal, setShowRepaymentModal] = useState(false);
  const [loanProducts, setLoanProducts] = useState<LoanProductDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoadingGuarantors, setIsLoadingGuarantors] = useState(false);
  const [guarantorError, setGuarantorError] = useState<string | null>(null);
  const [showFeeConsent, setShowFeeConsent] = useState(false);
  const [feeAccepted, setFeeAccepted] = useState(false);
  const [canFileForOthers, setCanFileForOthers] = useState(false);
  const [forMember, setForMember] = useState(false);
  const [memberQuery, setMemberQuery] = useState('');
  const [memberResults, setMemberResults] = useState<UserSearchDto[]>([]);
  const [selectedMember, setSelectedMember] = useState<UserSearchDto | null>(null);
  const [isSearchingMembers, setIsSearchingMembers] = useState(false);
  const [interestPrepaid, setInterestPrepaid] = useState(false);
  const [adminFeePrepaid, setAdminFeePrepaid] = useState(false);

  const STANDARD_DURATIONS = useMemo(() => [3, 6, 9, 12, 18, 24], []);

  // Theme colors (centralized in constants/app-theme.ts via useAppPalette)
  const bg = colors.bg;
  const textPrimary = colors.text;
  const textSecondary = colors.muted;
  const cardBg = colors.card;
  const inputBg = colors.input;
  const inputBorder = colors.border;
  const primary = colors.primary;

  const loanTypes = loanProducts.map((product) => product.loanName);
  const repaymentSources = ['Bank Transfer', 'Cash'];
  const selectedLoanProduct = useMemo(() => loanProducts.find((product) => product.loanId === loanType), [loanProducts, loanType]);

  // Tenure choices honour the product's configured cap (0 = uncapped).
  // The API re-checks the cap server-side; this keeps the picker honest.
  const durationOptions = useMemo(() => {
    const cap = selectedLoanProduct?.maxRepaymentDuration ?? 0;
    if (!selectedLoanProduct || cap <= 0) return STANDARD_DURATIONS;
    const allowed = STANDARD_DURATIONS.filter((months) => months <= cap);
    return allowed.length > 0 ? allowed : [cap];
  }, [STANDARD_DURATIONS, selectedLoanProduct]);

  useEffect(() => {
    if (!durationOptions.includes(Number(duration))) {
      setDuration(String(durationOptions[durationOptions.length - 1]));
    }
  }, [durationOptions, duration]);

  const selectedGuarantorsCount = guarantors.filter((g) => g.selected).length;

  // Estimate using the same math as the API: flat total on the original
  // principal for Fixed products, annuity on the declining balance for
  // Reducing products. The stored rate is the per-period fraction and the
  // frequency sets how many periods make a year.
  const { monthlyPayment, totalInterest, totalRepayment } = useMemo(() => {
    const principal = Number(amount) || 0;
    const months = Number(duration) || 0;
    if (principal <= 0 || months <= 0) {
      return { monthlyPayment: 0, totalInterest: 0, totalRepayment: 0 };
    }

    const storedFraction = selectedLoanProduct?.interestRate ?? 0;
    const monthsPerPeriod = selectedLoanProduct?.loanInterestFrequency ?? 1;
    const periodsPerYear = monthsPerPeriod > 0 ? 12 / monthsPerPeriod : 12;
    const annualizedRate = storedFraction * periodsPerYear;

    let totalInterestValue: number;
    if ((selectedLoanProduct?.interestType ?? 1) === 2) {
      const monthlyRate = annualizedRate / 12;
      if (monthlyRate <= 0) {
        totalInterestValue = 0;
      } else {
        const factor = Math.pow(1 + monthlyRate, months);
        totalInterestValue = ((principal * monthlyRate * factor) / (factor - 1)) * months - principal;
      }
    } else {
      totalInterestValue = principal * annualizedRate * (months / 12);
    }

    const totalRepaymentValue = principal + totalInterestValue;
    const monthlyPaymentValue = totalRepaymentValue / months;

    return {
      monthlyPayment: monthlyPaymentValue,
      totalInterest: totalInterestValue,
      totalRepayment: totalRepaymentValue,
    };
  }, [amount, duration, selectedLoanProduct]);

  useEffect(() => {
    const loadLoanFormData = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const products = await AccountService.getLoanProducts();
        setLoanProducts(products);
        try {
          const perms = await RoleService.getMyPermissions();
          setCanFileForOthers(perms.includes('loan.migrate'));
        } catch {
          setCanFileForOthers(false);
        }
      } catch {
        setLoadError('Unable to load loan products. Please try again.');
      } finally {
        setIsLoading(false);
      }
    };

    void loadLoanFormData();
  }, []);

  const toGuarantorList = (availableGuarantors: { id: string; firstName?: string | null; lastName?: string | null; membershipId?: string | null }[]): Guarantor[] =>
    availableGuarantors.map((guarantor) => {
      const name = `${guarantor.firstName ?? ''} ${guarantor.lastName ?? ''}`.trim() || guarantor.membershipId || 'Member';
      return {
        id: guarantor.id,
        name,
        joinDate: guarantor.membershipId ? `MEMBER ID: ${guarantor.membershipId}` : 'COOPERATIVE MEMBER',
        avatar: name.charAt(0).toUpperCase(),
        selected: false,
      };
    });

  // Fetch only the members qualified to guarantee the selected loan product,
  // sending that product's allowed guarantor types to the backend.
  const selectLoanType = (loanName: string) => {
    const product = loanProducts.find((item) => item.loanName === loanName);
    setLoanType(product?.loanId ?? '');
    setGuarantors([]);
    setGuarantorError(null);
    if (!product || (product.guarantorTypes ?? []).length === 0) {
      return;
    }
    setIsLoadingGuarantors(true);
    AccountService.getGuarantors(product.guarantorTypes)
      .then((availableGuarantors) => setGuarantors(toGuarantorList(availableGuarantors)))
      .catch(() => setGuarantorError('Unable to load qualified guarantors. Please try again.'))
      .finally(() => setIsLoadingGuarantors(false));
  };

  const toggleGuarantor = (id: string) => {
    const requiredGuarantors = selectedLoanProduct?.guarantorCount ?? 0;
    setGuarantors((current) => {
      const isSelected = current.find((guarantor) => guarantor.id === id)?.selected;
      const selectedCount = current.filter((guarantor) => guarantor.selected).length;
      if (!isSelected && selectedCount >= requiredGuarantors) return current;
      return current.map((guarantor) => guarantor.id === id ? { ...guarantor, selected: !guarantor.selected } : guarantor);
    });
  };

  const filteredGuarantors = guarantors.filter((g) =>
    g.name.toLowerCase().includes(searchGuarantors.toLowerCase())
  );

  const handleSubmit = () => {
    const requestedAmount = Number(amount);
    const requiredGuarantors = selectedLoanProduct?.guarantorCount ?? 0;
    if (!selectedLoanProduct || !Number.isFinite(requestedAmount) || requestedAmount <= 0 || !purpose.trim()) {
      showToast('Select a loan product, enter a valid amount, and describe the loan purpose.', 'warning');
      return;
    }
    const requestedMonths = Number(duration);
    const productCap = selectedLoanProduct.maxRepaymentDuration ?? 0;
    if (!Number.isFinite(requestedMonths) || requestedMonths <= 0) {
      showToast('Select a repayment duration.', 'warning');
      return;
    }
    if (productCap > 0 && requestedMonths > productCap) {
      showToast(`The longest tenure allowed on this loan product is ${productCap} months.`, 'warning');
      return;
    }
    if (selectedGuarantorsCount !== requiredGuarantors) {
      showToast(`Select exactly ${requiredGuarantors} guarantor${requiredGuarantors === 1 ? '' : 's'} for this loan product.`, 'warning');
      return;
    }
    if (!startDate || Number.isNaN(Date.parse(startDate))) {
      showToast(forMember ? 'Please pick the date the loan was taken.' : 'Please pick a preferred start date.', 'warning');
      return;
    }
    if (forMember) {
      if (!selectedMember) {
        showToast('Please search for and select the member this loan is for.', 'warning');
        return;
      }
      if (startDate > new Date().toISOString().slice(0, 10)) {
        showToast('The loan taken date cannot be in the future.', 'warning');
        return;
      }
    }

    // Validation passed: force the non-refundable processing-fee consent step.
    setFeeAccepted(false);
    setShowFeeConsent(true);
  };

  const searchMembers = async () => {
    if (!memberQuery.trim()) return;
    setIsSearchingMembers(true);
    try {
      setMemberResults(await AccountService.searchMembers(memberQuery.trim()));
    } catch {
      showToast('Member search failed.', 'warning');
    } finally {
      setIsSearchingMembers(false);
    }
  };

  const submitLoanRequest = async () => {
    if (!selectedLoanProduct) return;
    const requestedAmount = Number(amount);
    if (!Number.isFinite(requestedAmount) || requestedAmount <= 0) return;
    setShowFeeConsent(false);
    setIsSubmitting(true);
    try {
      const message = await AccountService.requestLoan({
        loanId: selectedLoanProduct.loanId,
        amount: requestedAmount,
        guarantors: guarantors.filter((guarantor) => guarantor.selected).map((guarantor) => guarantor.id),
        preferredStartDate: new Date(startDate).toISOString(),
        comment: purpose.trim(),
        duration: Number(duration),
        ...(forMember && selectedMember
          ? {
              memberId: selectedMember.id,
              takenDate: new Date(startDate).toISOString(),
              interestPrepaid,
              adminFeePrepaid,
            }
          : {}),
      });
      showToast(message || 'Loan request submitted.', 'success');
      router.back();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Please try again.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bg }]}>
      <Stack.Screen
        options={{
          headerShown: true,
          title: 'Request Loan',
          headerTitleStyle: { fontWeight: 'bold' },
          headerTintColor: textPrimary,
          headerStyle: { backgroundColor: bg },
          headerShadowVisible: false,
        }}
      />

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={[styles.subtitle, { color: textSecondary, marginBottom: 16 }]}>
            Please Complete The Single Form Below To Submit Your Request.
          </Text>

          {isLoading ? <ActivityIndicator style={styles.loadingIndicator} color={primary} /> : null}
          {loadError ? <Text style={styles.errorText}>{loadError}</Text> : null}

          {canFileForOthers && (
            <View style={[styles.section, { backgroundColor: cardBg, marginBottom: 24 }]}>
              <TouchableOpacity
                style={styles.checkRow}
                activeOpacity={0.7}
                onPress={() => {
                  setForMember((prev) => !prev);
                  setSelectedMember(null);
                  setMemberQuery('');
                  setMemberResults([]);
                }}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: forMember }}
              >
                <View style={[styles.consentCheckbox, { borderColor: forMember ? primary : inputBorder, backgroundColor: forMember ? primary : 'transparent' }]}>
                  {forMember && <Ionicons name="checkmark" size={16} color="#FFFFFF" />}
                </View>
                <Text style={[styles.checkText, { color: textPrimary }]}>
                  Requesting for a member (migrate an active loan)
                </Text>
              </TouchableOpacity>
              {forMember && (
                <View style={{ marginTop: 12, gap: 8 }}>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TextInput
                      style={[styles.input, { backgroundColor: inputBg, borderColor: inputBorder, color: textPrimary, flex: 1 }]}
                      value={memberQuery}
                      onChangeText={setMemberQuery}
                      placeholder="Search name, username, email"
                      placeholderTextColor={textSecondary}
                      onSubmitEditing={searchMembers}
                      returnKeyType="search"
                    />
                    <TouchableOpacity style={[styles.searchButton, { backgroundColor: primary }]} onPress={searchMembers} disabled={isSearchingMembers}>
                      {isSearchingMembers
                        ? <ActivityIndicator color="#FFFFFF" size="small" />
                        : <Text style={styles.searchButtonText}>Search</Text>}
                    </TouchableOpacity>
                  </View>
                  {memberResults.map((m) => (
                    <TouchableOpacity key={m.id} style={styles.memberResult} onPress={() => { setSelectedMember(m); setMemberResults([]); setMemberQuery(''); }}>
                      <Text style={[styles.memberResultName, { color: textPrimary }]}>
                        {[m.firstName, m.lastName].filter(Boolean).join(' ') || m.membershipId || m.id}
                      </Text>
                      {!!m.email && <Text style={[styles.memberResultMeta, { color: textSecondary }]}>{m.email}</Text>}
                    </TouchableOpacity>
                  ))}
                  {selectedMember && (
                    <Text style={[styles.filingFor, { color: primary }]}>
                      Filing for: {[selectedMember.firstName, selectedMember.lastName].filter(Boolean).join(' ') || selectedMember.id}
                    </Text>
                  )}
                </View>
              )}
            </View>
          )}

          {/* Section 1: Loan Details */}
          <View style={[styles.section, { backgroundColor: cardBg, marginBottom: 24, zIndex: 2000 }]}>
            <View style={styles.sectionHeader}>
              <View style={common.sectionBadge}><Text style={common.sectionBadgeText}>1</Text></View>
              <Text style={[styles.sectionTitle, { color: primary }]}>Loan Details</Text>
            </View>

            {/* Loan Type */}
            <View style={styles.formGroup}>
              <Text style={[styles.label, { color: textPrimary }]}>
                Loan Product <Text style={{ color: '#EF4444' }}>*</Text>
              </Text>
              <FloatingDropdown
                options={loanTypes}
                onSelect={selectLoanType}
                selectedValue={selectedLoanProduct?.loanName ?? ''}
                placeholder="Select Loan Type"
                isOpen={showLoanTypeModal}
                setIsOpen={setShowLoanTypeModal}
                isDark={isDark}
                cardBg={cardBg}
                inputBg={inputBg}
                inputBorder={inputBorder}
                textPrimary={textPrimary}
                textSecondary={textSecondary}
                primary={primary}
              />
            </View>

            {/* Amount */}
            <View style={styles.formGroup}>
              <Text style={[styles.label, { color: textPrimary }]}>
                Amount Requested (₦) <Text style={{ color: '#EF4444' }}>*</Text>
              </Text>
              <TextInput
                style={[styles.textInput, { backgroundColor: inputBg, borderColor: inputBorder, color: textPrimary }]}
                placeholder="Enter amount (e.g., 50000)"
                placeholderTextColor={textSecondary}
                keyboardType="numeric"
                value={amount}
                onChangeText={setAmount}
              />
              <Text style={[styles.helperText, { color: textSecondary }]}>
                {selectedLoanProduct ? `Processing fee: ₦${selectedLoanProduct.processingFee.toLocaleString()} · Interest: ${(selectedLoanProduct.interestRate * 100).toFixed(2)}%` : 'Select a loan product to see its terms.'}
              </Text>
            </View>

            {/* Purpose */}
            <View style={styles.formGroup}>
              <Text style={[styles.label, { color: textPrimary }]}>
                Purpose of Loan <Text style={{ color: '#EF4444' }}>*</Text>
              </Text>
              <TextInput
                style={[styles.textAreaInput, { backgroundColor: inputBg, borderColor: inputBorder, color: textPrimary }]}
                placeholder="Please describe briefly what you intend to use this loan for..."
                placeholderTextColor={textSecondary}
                multiline
                numberOfLines={4}
                value={purpose}
                onChangeText={setPurpose}
              />
            </View>
          </View>

          {/* Section 2: Repayment Plan */}
          <View style={[styles.section, { backgroundColor: cardBg, marginBottom: 24, zIndex: 1000 }]}>
            <View style={styles.sectionHeader}>
              <View style={common.sectionBadge}><Text style={common.sectionBadgeText}>2</Text></View>
              <Text style={[styles.sectionTitle, { color: primary }]}>Repayment Plan</Text>
            </View>

            {/* Duration */}
            <View style={styles.formGroup}>
              <View style={styles.durationHeader}>
                <Text style={[styles.label, { color: textPrimary }]}>Repayment Duration</Text>
                <Text style={[styles.durationValue, { color: primary }]}>{duration} Months</Text>
              </View>
              <View style={styles.sliderContainer}>
                {durationOptions.map((month) => (
                  <TouchableOpacity
                    key={month}
                    style={[styles.sliderButton, duration === String(month) && { backgroundColor: primary }]}
                    onPress={() => setDuration(String(month))}
                  >
                    <Text
                      style={[
                        styles.sliderButtonText,
                        { color: duration === String(month) ? '#FFFFFF' : textSecondary },
                      ]}
                    >
                      {month}M
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              {(selectedLoanProduct?.maxRepaymentDuration ?? 0) > 0 && (
                <Text style={[styles.helperText, { color: textSecondary }]}>
                  Up to {selectedLoanProduct?.maxRepaymentDuration} months allowed on this product.
                </Text>
              )}
            </View>

            {/* Preferred Start Date */}
            <View style={styles.formGroup}>
              <Text style={[styles.label, { color: textPrimary }]}>{forMember ? 'Loan Taken Date' : 'Preferred Start Date'}</Text>
              <DatePickerField
                value={startDate}
                onChange={setStartDate}
                dark={isDark}
                accent={primary}
                textPrimary={textPrimary}
                textSecondary={textSecondary}
                inputBorder={inputBorder}
                inputBg={inputBg}
              />
            </View>

            {/* Repayment Source */}
            <View style={styles.formGroup}>
              <Text style={[styles.label, { color: textPrimary }]}>Repayment Source</Text>
              <FloatingDropdown
                options={repaymentSources}
                onSelect={setRepaymentSource}
                selectedValue={repaymentSource}
                placeholder="Select Repayment Source"
                isOpen={showRepaymentModal}
                setIsOpen={setShowRepaymentModal}
                isDark={isDark}
                cardBg={cardBg}
                inputBg={inputBg}
                inputBorder={inputBorder}
                textPrimary={textPrimary}
                textSecondary={textSecondary}
                primary={primary}
              />
            </View>

            {/* Estimated Repayment Summary (Replicating Web Loan Calculator) */}
            <View style={[styles.calcContainer, { backgroundColor: isDark ? '#2D3748' : '#F7FAFC', borderColor: inputBorder }]}>
              <View style={styles.calcHeader}>
                <Ionicons name="calculator-outline" size={16} color={primary} />
                <Text style={[styles.calcTitle, { color: textPrimary }]}>Estimated Repayment Summary</Text>
              </View>
              <View style={styles.calcRow}>
                <Text style={[styles.calcLabel, { color: textSecondary }]}>Monthly Payment:</Text>
                <Text style={[styles.calcValueHighlight, { color: primary }]}>
                  {new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 2 }).format(monthlyPayment)}
                </Text>
              </View>
              <View style={styles.calcRow}>
                <Text style={[styles.calcLabel, { color: textSecondary }]}>Total Interest:</Text>
                <Text style={[styles.calcValue, { color: textPrimary }]}>
                  {new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 2 }).format(totalInterest)}
                </Text>
              </View>
              <View style={[styles.calcRow, styles.calcTotalRow, { borderTopColor: inputBorder }]}>
                <Text style={[styles.calcTotalLabel, { color: textPrimary }]}>Total Repayment:</Text>
                <Text style={[styles.calcTotalValue, { color: textPrimary }]}>
                  {new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 2 }).format(totalRepayment)}
                </Text>
              </View>
            </View>
          </View>

          {/* Section 3: Guarantors */}
          <View style={[styles.section, { backgroundColor: cardBg, marginBottom: 24 }]}>
            <View style={styles.sectionHeader}>
              <View style={common.sectionBadge}><Text style={common.sectionBadgeText}>3</Text></View>
              <Text style={[styles.sectionTitle, { color: primary }]}>Guarantors</Text>
            </View>

            <Text style={[styles.helperText, { color: textSecondary, marginBottom: 16 }]}>
              {selectedLoanProduct ? `Select exactly ${selectedLoanProduct.guarantorCount} guarantor${selectedLoanProduct.guarantorCount === 1 ? '' : 's'}.` : 'Select a loan product to see qualified guarantors.'}
            </Text>
            {isLoadingGuarantors ? <ActivityIndicator style={styles.loadingIndicator} color={primary} /> : null}
            {guarantorError ? <Text style={styles.errorText}>{guarantorError}</Text> : null}

            {/* Search Guarantors */}
            <View style={[styles.searchBox, { backgroundColor: inputBg, borderColor: inputBorder }]}>
              <Ionicons name="search" size={18} color={textSecondary} />
              <TextInput
                style={[styles.searchInput, { color: textPrimary }]}
                placeholder="Search for members"
                placeholderTextColor={textSecondary}
                value={searchGuarantors}
                onChangeText={setSearchGuarantors}
              />
            </View>

            {/* Guarantors List (Fixed Height and Scrollable) */}
            <View style={[styles.guarantorsContainer, { borderColor: inputBorder, backgroundColor: inputBg }]}>
              <ScrollView
                style={styles.guarantorsScrollView}
                nestedScrollEnabled={true}
                showsVerticalScrollIndicator={true}
                keyboardShouldPersistTaps="handled"
              >
                {filteredGuarantors.length > 0 ? (
                  filteredGuarantors.map((guarantor) => (
                    <TouchableOpacity
                      key={guarantor.id}
                      activeOpacity={0.7}
                      style={[
                        styles.guarantorItem,
                        { borderBottomColor: inputBorder },
                        guarantor.selected && { backgroundColor: isDark ? '#1E293B' : '#EFF6FF' },
                      ]}
                      onPress={() => toggleGuarantor(guarantor.id)}
                    >
                      <View style={styles.guarantorInfo}>
                        <View style={[styles.avatarCircle, { backgroundColor: primary }]}>
                          <Text style={[styles.avatarText, { color: colors.onPrimary }]}>{guarantor.avatar}</Text>
                        </View>
                        <View style={styles.guarantorDetails}>
                          <Text style={[styles.guarantorName, { color: textPrimary }]}>{guarantor.name}</Text>
                          <Text style={[styles.guarantorDate, { color: textSecondary }]}>
                            {guarantor.joinDate.toLowerCase()}
                          </Text>
                        </View>
                      </View>

                      <View
                        style={[
                          styles.checkbox,
                          guarantor.selected && { backgroundColor: primary, borderColor: primary },
                          { borderColor: inputBorder },
                        ]}
                      >
                        {guarantor.selected && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
                      </View>
                    </TouchableOpacity>
                  ))
                ) : (
                  <View style={styles.emptyGuarantors}>
                    <Text style={[styles.emptyGuarantorsText, { color: textSecondary }]}>
                      {!selectedLoanProduct
                        ? 'Select a loan product above to see qualified guarantors.'
                        : isLoadingGuarantors
                          ? 'Loading qualified guarantors…'
                          : 'No qualified guarantors found for this loan product.'}
                    </Text>
                  </View>
                )}
              </ScrollView>
            </View>

            <Text style={[styles.helperText, { color: textSecondary, marginTop: 16 }]}>
              Selected: {selectedGuarantorsCount} guarantor{selectedGuarantorsCount !== 1 ? 's' : ''}
            </Text>
          </View>

          {/* Submit Button */}
          <TouchableOpacity disabled={isLoading || isSubmitting} style={[styles.submitButton, { backgroundColor: primary }, (isLoading || isSubmitting) && styles.submitButtonDisabled]} onPress={handleSubmit}>
            <Text style={styles.submitButtonText}>{isSubmitting ? 'Submitting…' : 'Submit Application'}</Text>
            {!isSubmitting && <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Processing-fee consent: required checkbox before the loan request is sent */}
      <Modal visible={showFeeConsent} transparent animationType="fade" onRequestClose={() => setShowFeeConsent(false)}>
        <View style={styles.consentOverlay}>
          <View style={[styles.consentCard, { backgroundColor: cardBg }]}>
            <View style={[styles.consentIcon, { backgroundColor: isDark ? '#2D3748' : '#EFF6FF' }]}>
              <Ionicons name="receipt-outline" size={28} color={primary} />
            </View>
            <Text style={[styles.consentTitle, { color: textPrimary }]}>{forMember ? 'Confirm Migrated Loan' : 'Processing Fee Consent'}</Text>
            {forMember && selectedMember && (
              <Text style={[styles.consentBody, { color: textPrimary, fontWeight: '700' }]}>
                Filing for {[selectedMember.firstName, selectedMember.lastName].filter(Boolean).join(' ') || selectedMember.id} · taken on {startDate}.
              </Text>
            )}
            {!adminFeePrepaid && (
              <Text style={[styles.consentBody, { color: textSecondary }]}>
                This {selectedLoanProduct?.loanName ?? 'loan'} application carries a processing (admin) fee of{' '}
                <Text style={[styles.consentAmount, { color: textPrimary }]}>
                  {new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 2 }).format(selectedLoanProduct?.processingFee ?? 0)}
                </Text>
                . The fee is non-refundable once {forMember ? 'the member’s' : 'your'} application is submitted, whether or not the loan is approved.
              </Text>
            )}
            {!adminFeePrepaid && (
              <TouchableOpacity
                style={styles.consentCheckRow}
                activeOpacity={0.7}
                onPress={() => setFeeAccepted((prev) => !prev)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: feeAccepted }}
              >
                <View style={[styles.consentCheckbox, { borderColor: feeAccepted ? primary : inputBorder, backgroundColor: feeAccepted ? primary : 'transparent' }]}>
                  {feeAccepted && <Ionicons name="checkmark" size={16} color="#FFFFFF" />}
                </View>
                <Text style={[styles.consentCheckText, { color: textPrimary }]}>
                  {forMember ? 'The member understands and accepts the non-refundable processing fee.' : 'I understand and accept the non-refundable processing fee.'}
                </Text>
              </TouchableOpacity>
            )}
            {forMember && (
              <>
                <TouchableOpacity
                  style={styles.consentCheckRow}
                  activeOpacity={0.7}
                  onPress={() => setInterestPrepaid((prev) => !prev)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: interestPrepaid }}
                >
                  <View style={[styles.consentCheckbox, { borderColor: interestPrepaid ? primary : inputBorder, backgroundColor: interestPrepaid ? primary : 'transparent' }]}>
                    {interestPrepaid && <Ionicons name="checkmark" size={16} color="#FFFFFF" />}
                  </View>
                  <Text style={[styles.consentCheckText, { color: textPrimary }]}>
                    Interest on this loan has already been paid, so no interest transaction should be created.
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.consentCheckRow}
                  activeOpacity={0.7}
                  onPress={() => setAdminFeePrepaid((prev) => !prev)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: adminFeePrepaid }}
                >
                  <View style={[styles.consentCheckbox, { borderColor: adminFeePrepaid ? primary : inputBorder, backgroundColor: adminFeePrepaid ? primary : 'transparent' }]}>
                    {adminFeePrepaid && <Ionicons name="checkmark" size={16} color="#FFFFFF" />}
                  </View>
                  <Text style={[styles.consentCheckText, { color: textPrimary }]}>
                    Dues / admin fees for this loan have already been paid, so no admin-fee transaction should be created.
                  </Text>
                </TouchableOpacity>
              </>
            )}
            <View style={styles.consentButtons}>
              <TouchableOpacity
                style={[styles.consentButton, styles.consentCancel, { borderColor: inputBorder }]}
                onPress={() => setShowFeeConsent(false)}
              >
                <Text style={[styles.consentCancelText, { color: textSecondary }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.consentButton, { backgroundColor: primary }, !(forMember ? adminFeePrepaid || feeAccepted : feeAccepted) && styles.submitButtonDisabled]}
                disabled={!(forMember ? adminFeePrepaid || feeAccepted : feeAccepted) || isSubmitting}
                onPress={() => void submitLoanRequest()}
              >
                {isSubmitting
                  ? <ActivityIndicator color="#FFFFFF" />
                  : <Text style={styles.submitButtonText}>Confirm & Submit</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

export default RequestLoanScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingTop: 8,
    paddingBottom: 32,
  },
  subtitle: {
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 16,
  },
  loadingIndicator: {
    marginBottom: 16,
  },
  errorText: {
    color: '#DC2626',
    fontSize: 13,
    marginBottom: 16,
  },
  section: {
    padding: 16,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  formGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },
  textInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  textAreaInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  helperText: {
    fontSize: 12,
    marginTop: 6,
  },
  dropdownContainer: {
    position: 'relative',
    width: '100%',
  },
  dropdown: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  dropdownText: {
    fontSize: 14,
    fontWeight: '500',
  },
  floatingMenu: {
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    marginTop: 4,
    borderWidth: 1,
    borderRadius: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
    zIndex: 5000,
  },
  modalOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  modalOptionText: {
    fontSize: 14,
  },
  durationHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  durationValue: {
    fontSize: 14,
    fontWeight: '600',
  },
  sliderContainer: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
  },
  sliderButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    backgroundColor: 'rgba(0,0,0,0.05)',
    alignItems: 'center',
    flex: 1,
  },
  sliderButtonText: {
    fontSize: 12,
    fontWeight: '600',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  guarantorsContainer: {
    height: 240,
    borderWidth: 1,
    borderRadius: 8,
    overflow: 'hidden',
    marginTop: 8,
  },
  guarantorsScrollView: {
    flex: 1,
  },
  guarantorItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  emptyGuarantors: {
    paddingVertical: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyGuarantorsText: {
    fontSize: 13,
  },
  guarantorInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  avatarCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    fontWeight: '600',
    fontSize: 16,
  },
  guarantorDetails: {
    flex: 1,
  },
  guarantorName: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 4,
  },
  guarantorDate: {
    fontSize: 12,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 4,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  submitButton: {
    flexDirection: 'row',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 24,
  },
  submitButtonDisabled: {
    opacity: 0.6,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  calcContainer: {
    marginTop: 16,
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
  },
  calcHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  calcTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  calcRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  calcLabel: {
    fontSize: 12,
  },
  calcValue: {
    fontSize: 13,
    fontWeight: '600',
  },
  calcValueHighlight: {
    fontSize: 13,
    fontWeight: '700',
  },
  calcTotalRow: {
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1,
  },
  calcTotalLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  calcTotalValue: {
    fontSize: 15,
    fontWeight: '800',
  },
  consentOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  consentCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
  },
  consentIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  consentTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 8,
  },
  consentBody: {
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 16,
  },
  consentAmount: {
    fontWeight: '800',
  },
  consentCheckRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 20,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  checkText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 20,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  searchButton: {
    borderRadius: 10,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  searchButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  memberResult: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  memberResultName: {
    fontSize: 14,
    fontWeight: '600',
  },
  memberResultMeta: {
    fontSize: 12,
  },
  filingFor: {
    fontSize: 14,
    fontWeight: '700',
  },
  consentCheckbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  consentCheckText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 19,
  },
  consentButtons: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  consentButton: {
    flex: 1,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  consentCancel: {
    borderWidth: 1,
    backgroundColor: 'transparent',
  },
  consentCancelText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
