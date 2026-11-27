import React, { useState } from "react";
import { Button, Image, Text, View, StyleSheet, ScrollView, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";

export default function DetailsScreen({ route, navigation }) {
  const { 
    image,
    description,
    location,
    plantDescription,
    prediction, 
    allPredictions, 
    primaryModelAccuracy,
    inceptionV3Prediction,
    inceptionV3AllPredictions,
    inceptionV3ModelAccuracy,
    vgg19Prediction, 
    vgg19AllPredictions,
    vgg19ModelAccuracy,
    combinedAccuracy,
    bertConfidence,
    predictedSpecies,
    bestModel,
    // Set by SubmissionDetails' photo screening step.
    rejection,   // { category: "not_flower" | "flower_not_solidago", reason }
    screening,   // "possible_solidago" | "unavailable" when a prediction ran
  } = route.params;

  const isNotFlower = rejection?.category === "not_flower";

  // The predicted species / accuracy can arrive under different param names
  // depending on the entry screen (the submit flow only passes `prediction` and
  // `allPredictions`). Resolve them from whatever is available.
  const displaySpecies =
    predictedSpecies || prediction?.species || inceptionV3Prediction?.species;
  const displayAccuracy =
    combinedAccuracy ??
    prediction?.confidencePercentage ??
    inceptionV3ModelAccuracy;
  // The species model always spreads 100% across the 18 species, so a weak
  // top score is worth flagging even when the photo passed screening.
  const LOW_CONFIDENCE_PERCENT = 50;
  const isLowConfidence =
    displayAccuracy != null && parseFloat(displayAccuracy) < LOW_CONFIDENCE_PERCENT;
  const topPredictions =
    inceptionV3AllPredictions?.length
      ? inceptionV3AllPredictions
      : allPredictions?.length
      ? allPredictions
      : prediction
      ? [prediction]
      : [];

  return (
    <ScrollView 
      contentContainerStyle={{paddingBottom: 100, flexGrow: 1}}
      style={styles.scrollContainer}
    >
      <View style={styles.container}>
        <View style={styles.imageContainer}>
          <Image source={{ uri: image }} style={styles.image} />
        </View>

        {rejection ? (
          /* Photo failed the "is this plausibly a Solidago?" screening, so no
             species prediction was run. */
          <View style={styles.combinedAccuracyCard}>
            <Ionicons
              name={isNotFlower ? "close-circle-outline" : "flower-outline"}
              size={44}
              color="#4c5345"
              style={{ marginBottom: 8 }}
            />
            <Text style={styles.combinedAccuracyTitle}>Result</Text>
            <Text style={styles.rejectionTitle}>
              {isNotFlower ? "Not a Flower" : "Not a Solidago"}
            </Text>
            {!!rejection.reason && (
              <Text style={styles.rejectionReason}>{rejection.reason}</Text>
            )}
            <Text style={styles.rejectionTip}>
              {isNotFlower
                ? "FloraLens identifies Solidago (goldenrod) plants. Try a clear photo of the flower cluster and leaves."
                : "This flower doesn't look like a goldenrod. If you think it is one, try a closer, well-lit photo of the flower cluster and leaves."}
            </Text>
          </View>
        ) : prediction ? (
          <>
            {/* Predicted species + accuracy hero card */}
            <View style={styles.combinedAccuracyCard}>
              <Text style={styles.combinedAccuracyTitle}>Predicted Species</Text>
              <Text style={styles.speciesName}>{displaySpecies}</Text>
              {displayAccuracy != null && (
                <>
                  <Text style={styles.combinedAccuracyValue}>{displayAccuracy}%</Text>
                  <Text style={styles.combinedAccuracySubtext}>Model Confidence</Text>
                  {isLowConfidence && (
                    <View style={styles.lowConfidenceTag}>
                      <Text style={styles.lowConfidenceText}>
                        Low confidence — consider a clearer photo
                      </Text>
                    </View>
                  )}
                </>
              )}
              {screening === "unavailable" && (
                <Text style={styles.screeningNote}>
                  We couldn't verify that this photo shows a Solidago, so this
                  result may not be reliable.
                </Text>
              )}
            </View>

            {/* Top 3 InceptionV3 Predictions */}
            <View style={styles.modelScoresCard}>
              <Text style={styles.modelScoresTitle}>Top Species Predictions</Text>
              <Text style={styles.modelScoresSubtitle}>
                InceptionV3 Model Results
              </Text>

              {topPredictions.slice(0, 3).map((pred, index) => (
                <View key={index} style={styles.modelScoreRow}>
                  <View style={styles.modelScoreItem}>
                    <Text style={styles.modelScoreName}>
                      {index + 1}. {pred.species}
                    </Text>
                    <Text style={styles.modelScoreValue}>
                      {pred.confidencePercentage}%
                    </Text>
                    <View style={styles.modelScoreBar}>
                      <View 
                        style={[
                          styles.modelScoreBarFill, 
                          styles.inceptionBar,
                          { width: `${pred.confidencePercentage}%` }
                        ]} 
                      />
                    </View>
                  </View>
                </View>
              ))}
            </View>

            {/* Model Comparison Card - HIDDEN */}
            {false && <View style={styles.comparisonCard}>
              <Text style={styles.comparisonTitle}>Model Accuracy Comparison</Text>
              <View style={styles.modelComparisonRow}>
                <View style={styles.modelColumn}>
                  <Text style={styles.modelLabel}>ConvNeXt</Text>
                  <Text style={styles.modelAccuracy}>{primaryModelAccuracy || prediction.confidencePercentage}%</Text>
                </View>
                <View style={styles.divider} />
                <View style={styles.modelColumn}>
                  <Text style={styles.modelLabel}>InceptionV3</Text>
                  <Text style={styles.modelAccuracy}>{inceptionV3ModelAccuracy ? `${inceptionV3ModelAccuracy}%` : 'N/A'}</Text>
                </View>
                <View style={styles.divider} />
                <View style={styles.modelColumn}>
                  <Text style={styles.modelLabel}>VGG19</Text>
                  <Text style={styles.modelAccuracy}>{vgg19ModelAccuracy ? `${vgg19ModelAccuracy}%` : 'N/A'}</Text>
                </View>
              </View>
            </View>}

            {/* ConvNeXt Model Results - HIDDEN */}
            {false && <View style={styles.predictionCard}>
              <Text style={styles.sectionTitle}>ConvNeXt Model - Identified Species</Text>
              <Text style={styles.speciesName}>{prediction.species}</Text>
              <View style={styles.confidenceContainer}>
                <Text style={styles.confidenceLabel}>Confidence:</Text>
                <Text style={styles.confidenceValue}>
                  {prediction.confidencePercentage}%
                </Text>
              </View>
              <View style={styles.progressBar}>
                <View 
                  style={[
                    styles.progressFill, 
                    { width: `${prediction.confidencePercentage}%` }
                  ]} 
                />
              </View>
            </View>}

            {/* InceptionV3 Model Results - HIDDEN */}
            {false && inceptionV3Prediction && (
              <View style={styles.predictionCard}>
                <Text style={styles.sectionTitle}>InceptionV3 Model - Identified Species</Text>
                <Text style={styles.speciesName}>{inceptionV3Prediction.species}</Text>
                <View style={styles.confidenceContainer}>
                  <Text style={styles.confidenceLabel}>Confidence:</Text>
                  <Text style={styles.confidenceValue}>
                    {inceptionV3Prediction.confidencePercentage}%
                  </Text>
                </View>
                <View style={styles.progressBar}>
                  <View 
                    style={[
                      styles.progressFill, 
                      { width: `${inceptionV3Prediction.confidencePercentage}%` },
                      styles.inceptionV3ProgressFill
                    ]} 
                  />
                </View>
              </View>
            )}

            {/* VGG19 Model Results - HIDDEN */}
            {false && vgg19Prediction && (
              <View style={styles.predictionCard}>
                <Text style={styles.sectionTitle}>VGG19 Model - Identified Species</Text>
                <Text style={styles.speciesName}>{vgg19Prediction.species}</Text>
                <View style={styles.confidenceContainer}>
                  <Text style={styles.confidenceLabel}>Confidence:</Text>
                  <Text style={styles.confidenceValue}>
                    {vgg19Prediction.confidencePercentage}%
                  </Text>
                </View>
                <View style={styles.progressBar}>
                  <View 
                    style={[
                      styles.progressFill, 
                      { width: `${vgg19Prediction.confidencePercentage}%` },
                      styles.vgg19ProgressFill
                    ]} 
                  />
                </View>
              </View>
            )}

            {/* ConvNeXt Model Alternative Predictions - HIDDEN */}
            {false && allPredictions && allPredictions.length > 1 && (
              <View style={styles.alternativeCard}>
                <Text style={styles.sectionTitle}>ConvNeXt Model - Alternative Predictions</Text>
                {allPredictions.slice(1).map((pred, index) => (
                  <View key={index} style={styles.alternativeItem}>
                    <Text style={styles.alternativeSpecies}>
                      {index + 2}. {pred.species}
                    </Text>
                    <Text style={styles.alternativeConfidence}>
                      {pred.confidencePercentage}%
                    </Text>
                  </View>
                ))}
              </View>
            )}

            {/* InceptionV3 Model Alternative Predictions - HIDDEN */}
            {false && inceptionV3AllPredictions && inceptionV3AllPredictions.length > 1 && (
              <View style={styles.alternativeCard}>
                <Text style={styles.sectionTitle}>InceptionV3 Model - Alternative Predictions</Text>
                {inceptionV3AllPredictions.slice(1).map((pred, index) => (
                  <View key={index} style={styles.alternativeItem}>
                    <Text style={styles.alternativeSpecies}>
                      {index + 2}. {pred.species}
                    </Text>
                    <Text style={styles.alternativeConfidence}>
                      {pred.confidencePercentage}%
                    </Text>
                  </View>
                ))}
              </View>
            )}

            {/* VGG19 Model Alternative Predictions - HIDDEN */}
            {false && vgg19AllPredictions && vgg19AllPredictions.length > 1 && (
              <View style={styles.alternativeCard}>
                <Text style={styles.sectionTitle}>VGG19 Model - Alternative Predictions</Text>
                {vgg19AllPredictions.slice(1).map((pred, index) => (
                  <View key={index} style={styles.alternativeItem}>
                    <Text style={styles.alternativeSpecies}>
                      {index + 2}. {pred.species}
                    </Text>
                    <Text style={styles.alternativeConfidence}>
                      {pred.confidencePercentage}%
                    </Text>
                  </View>
                ))}
              </View>
            )}

            {/* About Solidago - HIDDEN */}
            {false && <View style={styles.infoCard}>
              <Text style={styles.infoTitle}>About Solidago (Goldenrod)</Text>
              <Text style={styles.infoText}>
                Solidago plants are flowering plants in the family Asteraceae. 
                They are commonly known as goldenrods and are important for 
                pollinators, particularly bees and butterflies.
              </Text>
            </View>}
          </>
        ) : (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>
              No prediction results available. Please try again.
            </Text>
          </View>
        )}

        {rejection ? (
          <View style={styles.buttonContainer}>
            <TouchableOpacity
              style={styles.tryAgainButton}
              onPress={() => navigation.navigate("Tabs", { screen: "Home" })}
            >
              <Text style={styles.chatButtonText}>Try Another Photo</Text>
            </TouchableOpacity>
          </View>
        ) : (
        <View style={styles.buttonContainer}>
          <TouchableOpacity
            style={styles.chatButton}
            onPress={() =>
              navigation.navigate("Chat", {
                image,
                prediction,
                inceptionV3Prediction,
                plantDescription,
              })
            }
          >
            <Text style={styles.chatButtonText}>Chat with AI</Text>
          </TouchableOpacity>

          <Button 
            title="Analyze Another Plant" 
            onPress={() => navigation.navigate("Tabs")} 
            color="#7E8973"
          />
        </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContainer: {
    flex: 1,
    backgroundColor: '#eae2dc',
  },
  container: {
    padding: 20,
    alignItems: 'center',
    width: '100%',
  },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    marginBottom: 20,
    marginTop: 10,
    textAlign: 'center',
    color: '#333',
  },
  imageContainer: {
    width: '100%',
    alignItems: 'center',
    marginBottom: 20,
  },
  image: {
    width: 280,
    height: 280,
    resizeMode: "cover",
    borderRadius: 15,
    borderWidth: 3,
    borderColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  speciesCard: {
    width: '100%',
    backgroundColor: '#007AFF',
    padding: 25,
    borderRadius: 15,
    marginBottom: 15,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 4.65,
    elevation: 6,
  },
  speciesTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
    opacity: 0.9,
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  speciesName: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 8,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  speciesSubtext: {
    fontSize: 12,
    color: '#FFFFFF',
    opacity: 0.8,
    textAlign: 'center',
  },
  combinedAccuracyCard: {
    width: '100%',
    backgroundColor: '#E8E8E8',
    padding: 25,
    borderRadius: 15,
    marginBottom: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3.84,
    elevation: 5,
    alignItems: 'center',
  },
  combinedAccuracyTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 10,
  },
  speciesName: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#007AFF',
    marginBottom: 15,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  combinedAccuracyValue: {
    fontSize: 48,
    fontWeight: 'bold',
    color: '#007AFF',
    marginBottom: 5,
  },
  combinedAccuracySubtext: {
    fontSize: 12,
    color: '#666',
    textAlign: 'center',
    marginTop: 5,
    marginBottom: 8,
  },
  bestModelText: {
    fontSize: 11,
    color: '#888',
    textAlign: 'center',
    fontStyle: 'italic',
  },
  modelScoresCard: {
    width: '100%',
    backgroundColor: 'white',
    padding: 20,
    borderRadius: 15,
    marginBottom: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 3,
  },
  modelScoresTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 5,
    textAlign: 'center',
  },
  modelScoresSubtitle: {
    fontSize: 12,
    color: '#888',
    textAlign: 'center',
    marginBottom: 20,
    fontStyle: 'italic',
  },
  modelScoreRow: {
    marginBottom: 15,
  },
  modelScoreItem: {
    width: '100%',
  },
  modelScoreName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#555',
    marginBottom: 5,
  },
  modelScoreValue: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
  },
  modelScoreBar: {
    width: '100%',
    height: 8,
    backgroundColor: '#e0e0e0',
    borderRadius: 4,
    overflow: 'hidden',
  },
  modelScoreBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  vgg19Bar: {
    backgroundColor: '#007AFF',
  },
  inceptionBar: {
    backgroundColor: '#FF9500',
  },
  convnextBar: {
    backgroundColor: '#28A745',
  },
  bertBar: {
    backgroundColor: '#9C27B0',
  },
  bertInfoContainer: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 20,
    marginVertical: 10,
    alignItems: 'center',
  },
  bertInfoText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#fff',
    marginBottom: 4,
  },
  bertConfidenceText: {
    fontSize: 12,
    color: '#e8f5e9',
  },
  comparisonCard: {
    width: '100%',
    backgroundColor: '#F0F8FF',
    padding: 20,
    borderRadius: 15,
    marginBottom: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 3,
    borderWidth: 2,
    borderColor: '#007AFF',
  },
  comparisonTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#007AFF',
    marginBottom: 15,
    textAlign: 'center',
  },
  modelComparisonRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  modelColumn: {
    flex: 1,
    alignItems: 'center',
  },
  divider: {
    width: 2,
    height: 60,
    backgroundColor: '#007AFF',
    marginHorizontal: 10,
  },
  modelLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
    marginBottom: 8,
    textAlign: 'center',
  },
  modelAccuracy: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#007AFF',
  },
  predictionCard: {
    width: '100%',
    backgroundColor: 'white',
    padding: 20,
    borderRadius: 15,
    marginBottom: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 3,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#666',
    marginBottom: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  speciesName: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#28A745',
    marginBottom: 15,
    textAlign: 'center',
  },
  confidenceContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  confidenceLabel: {
    fontSize: 16,
    color: '#666',
  },
  confidenceValue: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#007AFF',
  },
  progressBar: {
    width: '100%',
    height: 10,
    backgroundColor: '#e0e0e0',
    borderRadius: 5,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#28A745',
    borderRadius: 5,
  },
  inceptionV3ProgressFill: {
    backgroundColor: '#FF9500',
  },
  vgg19ProgressFill: {
    backgroundColor: '#007AFF',
  },
  alternativeCard: {
    width: '100%',
    backgroundColor: 'white',
    padding: 20,
    borderRadius: 15,
    marginBottom: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 3,
  },
  alternativeItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  alternativeSpecies: {
    fontSize: 14,
    color: '#333',
    flex: 1,
  },
  alternativeConfidence: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
  },
  infoCard: {
    width: '100%',
    backgroundColor: '#E8F5E9',
    padding: 20,
    borderRadius: 15,
    marginBottom: 15,
  },
  infoTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2E7D32',
    marginBottom: 10,
  },
  infoText: {
    fontSize: 14,
    lineHeight: 20,
    color: '#1B5E20',
  },
  errorCard: {
    width: '100%',
    backgroundColor: '#FFEBEE',
    padding: 20,
    borderRadius: 15,
    marginBottom: 15,
  },
  errorText: {
    fontSize: 16,
    color: '#C62828',
    textAlign: 'center',
  },
  buttonContainer: {
    width: '100%',
    marginTop: 10,
    marginBottom: 20,
    gap: 15,
  },
  chatButton: {
    backgroundColor: '#28A745',
    paddingVertical: 15,
    paddingHorizontal: 30,
    borderRadius: 10,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 3,
  },
  tryAgainButton: {
    backgroundColor: '#4c5345',
    paddingVertical: 15,
    paddingHorizontal: 30,
    borderRadius: 10,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 3,
  },
  rejectionTitle: {
    fontSize: 30,
    fontWeight: 'bold',
    color: '#4c5345',
    marginBottom: 10,
    textAlign: 'center',
  },
  rejectionReason: {
    fontSize: 16,
    color: '#2f2f28',
    textAlign: 'center',
    marginBottom: 12,
  },
  rejectionTip: {
    fontSize: 13,
    color: '#666',
    textAlign: 'center',
    lineHeight: 19,
  },
  lowConfidenceTag: {
    marginTop: 4,
    backgroundColor: '#FFF3CD',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  lowConfidenceText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#8A6D3B',
    textAlign: 'center',
  },
  screeningNote: {
    marginTop: 10,
    fontSize: 12,
    color: '#888',
    textAlign: 'center',
    fontStyle: 'italic',
  },
  chatButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
});